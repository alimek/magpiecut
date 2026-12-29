import AVFoundation

/// The K-weighting of BS.1770 below is only right at this rate, so every take is converted to it.
private let sampleRate = 48_000.0
/// Speech is looked for in steps of 10 ms.
private let step = 480
/// A line of a film. Longer than this is the wrong file, or a recording nobody stopped.
private let longestSeconds = 300.0
/// How loud Zosia, Samantha and the other everyday voices of macOS are, in LUFS.
private let targetLoudness = -16.0
private let loudestPeak: Float = 0.89  // -1 dB
/// A take that needs more than this has more noise than voice.
private let mostGain = 30.0

/// Turns somebody's own recording of a line into the same kind of file as a macOS voice makes:
/// one channel, no silence around the words, and as loud as the other lines.
func readVoice(_ path: URL, to output: URL) async throws -> AudioMessage {
  let take = try await monoSamples(path)
  let heard = weighted(take)
  guard let words = findWords(heard) else {
    throw Failure(.nothingSpoken, "Nothing can be heard in the recording")
  }
  let gain = min(mostGain, targetLoudness - loudness(heard[words]))
  var voice = take[words].map { $0 * Float(pow(10, gain / 20)) }
  limitPeaks(&voice)
  fadeEdges(&voice)
  try write(voice, to: output)
  return AudioMessage(
    durationMs: milliseconds(AVAudioFramePosition(voice.count), at: sampleRate))
}

private func monoSamples(_ path: URL) async throws -> [Float] {
  let unreadable = Failure(.unreadable, "The file has no sound that macOS can read")
  let asset = AVURLAsset(url: path)
  guard let track = try? await asset.loadTracks(withMediaType: .audio).first,
    let reader = try? AVAssetReader(asset: asset)
  else { throw unreadable }
  let sound = AVAssetReaderTrackOutput(
    track: track,
    outputSettings: [
      AVFormatIDKey: kAudioFormatLinearPCM,
      AVSampleRateKey: sampleRate,
      AVNumberOfChannelsKey: 1,
      AVLinearPCMBitDepthKey: 32,
      AVLinearPCMIsFloatKey: true,
      AVLinearPCMIsBigEndianKey: false,
      AVLinearPCMIsNonInterleaved: false,
    ])
  guard reader.canAdd(sound) else { throw unreadable }
  reader.add(sound)
  guard reader.startReading() else { throw unreadable }

  var samples: [Float] = []
  while let buffer = sound.copyNextSampleBuffer() {
    guard let block = CMSampleBufferGetDataBuffer(buffer) else { continue }
    let count = CMBlockBufferGetDataLength(block) / MemoryLayout<Float>.size
    let part = try [Float](unsafeUninitializedCapacity: count) { target, filled in
      guard let start = target.baseAddress,
        CMBlockBufferCopyDataBytes(
          block, atOffset: 0, dataLength: count * MemoryLayout<Float>.size, destination: start)
          == kCMBlockBufferNoErr
      else { throw unreadable }
      filled = count
    }
    samples += part
    guard Double(samples.count) <= longestSeconds * sampleRate else {
      reader.cancelReading()
      throw Failure(.tooLong, "The recording is longer than 5 minutes")
    }
  }
  guard reader.status == .completed else { throw Failure(.unreadable, "The file is damaged") }
  return samples
}

/// The sound as an ear weighs it (BS.1770), which also takes away the rumble of a desk.
private func weighted(_ samples: [Float]) -> [Double] {
  var shelf = Filter(
    b: (1.53512485958697, -2.69169618940638, 1.19839281085285),
    a: (-1.69065929318241, 0.73248077421585))
  var highPass = Filter(b: (1, -2, 1), a: (-1.99004745483398, 0.99007225036621))
  return samples.map { highPass.next(shelf.next(Double($0))) }
}

private struct Filter {
  let b: (Double, Double, Double)
  let a: (Double, Double)
  private var first = 0.0
  private var second = 0.0

  init(b: (Double, Double, Double), a: (Double, Double)) {
    self.b = b
    self.a = a
  }

  mutating func next(_ input: Double) -> Double {
    let output = b.0 * input + first
    first = b.1 * input - a.0 * output + second
    second = b.2 * input - a.1 * output
    return output
  }
}

private func power(_ samples: some Collection<Double>) -> Double {
  samples.reduce(0) { $0 + $1 * $1 } / Double(max(1, samples.count))
}

private func decibels(_ power: Double) -> Double { 10 * log10(max(power, 1e-12)) }

/// From just before the first word to just after the last. A room is never silent, so what counts
/// as a word depends on the noise. A click of the mouse is too short to be one.
private func findWords(_ heard: [Double]) -> Range<Int>? {
  let levels = stride(from: 0, to: heard.count, by: step).map {
    decibels(power(heard[$0..<min($0 + step, heard.count)]))
  }
  guard let loudest = levels.max(), loudest > -55 else { return nil }
  let noise = levels.sorted()[levels.count / 10]
  let threshold = max(loudest - 45, min(noise + 10, loudest - 25))

  // Sounds with less than 150 ms between them belong together, like "a potem", which stops at the p.
  let longestStop = 15
  let shortestWord = 10
  var words: Range<Int>?
  var loud: [Int] = []
  func close() {
    if loud.count >= shortestWord, let first = loud.first, let last = loud.last {
      words = (words?.lowerBound ?? first)..<(last + 1)
    }
    loud = []
  }
  for (index, level) in levels.enumerated() where level > threshold {
    if let last = loud.last, index - last > longestStop { close() }
    loud.append(index)
  }
  close()
  return words.map {
    max(0, $0.lowerBound - 10) * step..<min(heard.count, ($0.upperBound + 20) * step)
  }
}

/// Integrated loudness in LUFS. Pauses between words don't count.
private func loudness(_ heard: ArraySlice<Double>) -> Double {
  let block = Int(0.4 * sampleRate)
  let starts = stride(
    from: heard.startIndex, through: max(heard.startIndex, heard.endIndex - block), by: block / 4)
  let powers = starts.map { power(heard[$0..<min($0 + block, heard.endIndex)]) }
  func average(above limit: Double) -> Double {
    let loud = powers.filter { decibels($0) - 0.691 > limit }
    return decibels(loud.reduce(0, +) / Double(max(1, loud.count))) - 0.691
  }
  return average(above: average(above: -70) - 10)
}

/// Turns down only the moments around a peak. The gain of a block is never above what that block
/// and its neighbours need, so moving evenly between blocks can't let a peak through.
private func limitPeaks(_ voice: inout [Float]) {
  let size = 240
  let needed = stride(from: 0, to: voice.count, by: size).map { start in
    let peak = voice[start..<min(start + size, voice.count)].reduce(0) { max($0, abs($1)) }
    return min(1, loudestPeak / max(peak, loudestPeak))
  }
  guard needed.contains(where: { $0 < 1 }) else { return }
  let gains = needed.indices.map { index in
    needed[max(0, index - 1)...min(needed.count - 1, index + 1)].min() ?? 1
  }
  for index in voice.indices {
    let position = (Float(index) + 0.5) / Float(size) - 0.5
    let before = max(0, Int(position.rounded(.down)))
    let after = min(gains.count - 1, before + 1)
    let share = min(1, max(0, position - Float(before)))
    voice[index] *= gains[before] * (1 - share) + gains[after] * share
  }
}

/// Without this, cutting into the noise of a room can be heard as a click.
private func fadeEdges(_ voice: inout [Float]) {
  let length = min(step, voice.count / 2)
  for index in 0..<length {
    let gain = Float(index) / Float(length)
    voice[index] *= gain
    voice[voice.count - 1 - index] *= gain
  }
}

private func write(_ voice: [Float], to output: URL) throws {
  guard
    let format = AVAudioFormat(standardFormatWithSampleRate: sampleRate, channels: 1),
    let buffer = AVAudioPCMBuffer(
      pcmFormat: format, frameCapacity: AVAudioFrameCount(voice.count)),
    let samples = buffer.floatChannelData?[0]
  else { throw Failure(.unexpected, "No memory for the recording") }
  buffer.frameLength = AVAudioFrameCount(voice.count)
  for (index, sample) in voice.enumerated() { samples[index] = sample }
  do {
    let file = try makeWAV(output, like: format)
    try file.write(from: buffer)
    file.close()
  } catch {
    throw Failure(.writeFailed, error.localizedDescription)
  }
}
