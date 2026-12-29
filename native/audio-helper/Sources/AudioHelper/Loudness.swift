import AVFoundation
import Accelerate

/// The loudest moment of every tenth of a second, for a picture of the sound.
func readLevels(_ path: URL) throws -> LevelsMessage {
  let input = try openSound(path)
  let tenth = AVAudioFrameCount(input.processingFormat.sampleRate / 10)
  var levels: [Int] = []
  try readPieces(of: input, frames: tenth) { piece in
    guard let channels = piece.floatChannelData else {
      throw Failure(.unreadable, "The file has an unknown sound format")
    }
    var loudest: Float = 0
    for channel in 0..<Int(piece.format.channelCount) {
      loudest = max(
        loudest,
        vDSP.maximumMagnitude(
          UnsafeBufferPointer(start: channels[channel], count: Int(piece.frameLength))))
    }
    levels.append(Int((min(loudest, 1) * 100).rounded()))
  }
  return LevelsMessage(levels: levels)
}
