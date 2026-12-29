import AVFoundation

/// Reads a whole music file, because the length in the header of an MP3 can be a guess, and a
/// damaged file should fail now rather than in the middle of a render. Chromium can't play AIFF
/// or Apple Lossless, so those are also written to `wav`, without loss.
func readMusic(_ path: URL, wav: URL) throws -> AudioMessage {
  let input = try openSound(path)
  let format = input.processingFormat
  let converts = needsWAV(input)
  var output: AVAudioFile?
  if converts {
    output = try writing { try makeWAV(wav, like: format, bits: 24) }
  }

  var frames: AVAudioFramePosition = 0
  try readPieces(of: input, frames: 65_536) { piece in
    frames += AVAudioFramePosition(piece.frameLength)
    try writing { try output?.write(from: piece) }
  }
  guard frames > 0 else { throw Failure(.unreadable, "The file has no sound") }
  return AudioMessage(
    durationMs: milliseconds(frames, at: format.sampleRate), converted: converts)
}

func openSound(_ path: URL) throws -> AVAudioFile {
  do {
    return try AVAudioFile(forReading: path)
  } catch {
    throw Failure(.unreadable, "The file has no sound that macOS can read")
  }
}

/// Reads a file to its end in pieces of `frames`, so a long song never has to fit in memory.
func readPieces(
  of input: AVAudioFile, frames: AVAudioFrameCount, _ use: (AVAudioPCMBuffer) throws -> Void
) throws {
  guard let piece = AVAudioPCMBuffer(pcmFormat: input.processingFormat, frameCapacity: frames)
  else {
    throw Failure(.unreadable, "The file has an unknown sound format")
  }
  while true {
    do {
      try input.read(into: piece)
    } catch {
      // Some decoders report the end of the file as an error.
      if input.framePosition >= input.length { return }
      throw Failure(.unreadable, "The file is damaged")
    }
    if piece.frameLength == 0 { return }
    try use(piece)
  }
}

private func needsWAV(_ file: AVAudioFile) -> Bool {
  let codec = file.fileFormat.streamDescription.pointee.mFormatID
  let ending = file.url.pathExtension.lowercased()
  return codec == kAudioFormatAppleLossless || ["aif", "aiff", "aifc"].contains(ending)
}

private func writing<Value>(_ work: () throws -> Value) throws -> Value {
  do {
    return try work()
  } catch {
    throw Failure(.writeFailed, error.localizedDescription)
  }
}

func makeWAV(_ url: URL, like format: AVAudioFormat, bits: Int = 16) throws -> AVAudioFile {
  try AVAudioFile(
    forWriting: url,
    settings: [
      AVFormatIDKey: kAudioFormatLinearPCM,
      AVSampleRateKey: format.sampleRate,
      AVNumberOfChannelsKey: format.channelCount,
      AVLinearPCMBitDepthKey: bits,
      AVLinearPCMIsFloatKey: false,
      AVLinearPCMIsBigEndianKey: false,
    ],
    commonFormat: format.commonFormat, interleaved: format.isInterleaved)
}

/// Rounded down, so nobody reads past the end.
func milliseconds(_ frames: AVAudioFramePosition, at sampleRate: Double) -> Int {
  Int(Double(frames) * 1000 / sampleRate)
}
