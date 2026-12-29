@preconcurrency import AVFoundation

/// Every installed voice made for reading text aloud, so without the singing and joke ones. The
/// oldest voices are left out too: they obey commands inside a text, such as `[[volm 0]]`.
private func readingVoices() -> [AVSpeechSynthesisVoice] {
  AVSpeechSynthesisVoice.speechVoices().filter {
    !$0.voiceTraits.contains(.isNoveltyVoice) && !$0.voiceTraits.contains(.isPersonalVoice)
      && !$0.identifier.hasPrefix("com.apple.speech.synthesis.voice.")
  }
}

func listVoices() {
  for voice in readingVoices() {
    let quality: VoiceMessage.Quality =
      switch voice.quality {
      case .premium: .premium
      case .enhanced: .enhanced
      default: .standard
      }
    emit(
      VoiceMessage(
        id: voice.identifier, name: voice.name, language: voice.language, quality: quality))
  }
}

/// Speaks into a WAV file. Nothing is played.
@MainActor
func speak(_ text: String, voice id: String, to output: URL) async throws -> AudioMessage {
  guard let voice = readingVoices().first(where: { $0.identifier == id }) else {
    throw Failure(.voiceNotFound, "The voice \(id) is not installed")
  }
  // A backquote starts a command in the Eloquence voices and is never read aloud.
  let utterance = AVSpeechUtterance(string: text.replacingOccurrences(of: "`", with: " "))
  utterance.voice = voice

  let synthesizer = AVSpeechSynthesizer()
  let recording = Recording(output)
  synthesizer.delegate = recording
  try await withCheckedThrowingContinuation { continuation in
    recording.finish = { continuation.resume(with: $0) }
    synthesizer.write(utterance) { recording.add($0) }
  }
  return try recording.close()
}

/// Collects what the synthesizer says. The synthesizer calls it on the main thread only.
private final class Recording: NSObject, AVSpeechSynthesizerDelegate, @unchecked Sendable {
  var finish: ((Result<Void, any Error>) -> Void)?
  private let output: URL
  private var file: AVAudioFile?
  private var frames: AVAudioFramePosition = 0
  private var isSilent = true
  private var sampleRate = 0.0

  init(_ output: URL) { self.output = output }

  func add(_ buffer: AVAudioBuffer) {
    // A long text comes in parts with an empty buffer after each, so that is not the end.
    guard finish != nil, let sound = buffer as? AVAudioPCMBuffer, sound.frameLength > 0 else {
      return
    }
    do {
      let file = try self.file ?? makeWAV(output, like: sound.format)
      self.file = file
      try file.write(from: sound)
      frames += AVAudioFramePosition(sound.frameLength)
      sampleRate = sound.format.sampleRate
      isSilent = isSilent && !hasSound(sound)
    } catch {
      end(.failure(Failure(.writeFailed, error.localizedDescription)))
    }
  }

  func speechSynthesizer(_: AVSpeechSynthesizer, didFinish _: AVSpeechUtterance) {
    end(.success(()))
  }

  func speechSynthesizer(_: AVSpeechSynthesizer, didCancel _: AVSpeechUtterance) {
    end(.failure(Failure(.unexpected, "macOS stopped speaking before the end")))
  }

  /// Closing the file writes its final length.
  func close() throws -> AudioMessage {
    file = nil
    guard !isSilent else {
      throw Failure(.nothingSpoken, "The voice has nothing to say for this text")
    }
    return AudioMessage(durationMs: milliseconds(frames, at: sampleRate))
  }

  private func end(_ result: Result<Void, any Error>) {
    finish?(result)
    finish = nil
  }
}

/// Some voices answer a text without words with a moment of silence.
private func hasSound(_ buffer: AVAudioPCMBuffer) -> Bool {
  let count = Int(buffer.frameLength) * buffer.stride
  if let samples = buffer.floatChannelData?[0] {
    return (0..<count).contains { abs(samples[$0]) > 0.001 }
  }
  if let samples = buffer.int16ChannelData?[0] {
    return (0..<count).contains { samples[$0].magnitude > 32 }
  }
  return true
}
