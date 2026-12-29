@preconcurrency import AVFoundation

/// Decode only this part, with silence for gaps so speech times stay on the video clock.
func extractAudio(_ video: AVAsset, window: CMTimeRange, to file: URL) async throws -> Bool {
  let tracks = try await video.loadTracks(withMediaType: .audio)
  guard !tracks.isEmpty else { return false }
  let reader = try AVAssetReader(asset: video)
  reader.timeRange = window
  let rate = 16000.0
  guard let format = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 1) else {
    return false
  }
  let output = AVAssetReaderAudioMixOutput(audioTracks: tracks, audioSettings: format.settings)
  guard reader.canAdd(output) else { return false }
  reader.add(output)
  guard reader.startReading() else { return false }
  let sound = try AVAudioFile(forWriting: file, settings: format.settings)
  while let sample = output.copyNextSampleBuffer() {
    let position = Int64(((sample.presentationTimeStamp - window.start).seconds * rate).rounded())
    let gap = position - sound.framePosition
    if gap > 0 {
      guard gap <= Int64(window.duration.seconds * rate),
        let silence = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: UInt32(gap))
      else { return false }
      silence.frameLength = silence.frameCapacity
      silence.floatChannelData?[0].update(repeating: 0, count: Int(gap))
      try sound.write(from: silence)
    }
    let skip = max(0, -Int(gap))
    let count = sample.numSamples - skip
    if count <= 0 { continue }
    guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: UInt32(count)) else {
      return false
    }
    buffer.frameLength = buffer.frameCapacity
    guard
      CMSampleBufferCopyPCMDataIntoAudioBufferList(
        sample, at: Int32(skip), frameCount: Int32(count),
        into: buffer.mutableAudioBufferList) == noErr
    else { return false }
    try sound.write(from: buffer)
  }
  return reader.status == .completed && sound.framePosition > 0
}
