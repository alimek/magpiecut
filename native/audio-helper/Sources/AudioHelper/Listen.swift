@preconcurrency import AVFoundation
import SoundAnalysis
@preconcurrency import Speech

private struct Cue: Encodable, Sendable {
  let type = "cue"
  let summary: String
  let startMs: Int
  let endMs: Int

  init(_ text: String, start: Double, end: Double) {
    summary = text.trimmingCharacters(in: .whitespacesAndNewlines)
    startMs = max(0, Int((start * 1000).rounded()))
    endMs = Int((end * 1000).rounded())
  }
}

func classify(_ file: URL) throws {
  let analyzer = try SNAudioFileAnalyzer(url: file)
  let request = try SNClassifySoundRequest(classifierIdentifier: .version1)
  request.windowDuration = CMTime(value: 1, timescale: 1)
  request.overlapFactor = 0.75
  let observer = Sounds()
  try analyzer.add(request, withObserver: observer)
  analyzer.analyze()
  withExtendedLifetime(observer) {}
}

private final class Sounds: NSObject, SNResultsObserving {
  func request(_ request: any SNRequest, didProduce result: any SNResult) {
    guard let result = result as? SNClassificationResult else { return }
    // Real music scores above 0.7. Noise and speech reach 0.5 as "music".
    for sound in result.classifications where sound.confidence >= 0.6 {
      switch sound.identifier {
      case "laughter", "baby_laughter", "belly_laugh", "applause", "clapping", "cheering",
        "music", "singing", "whistling", "dog_bark", "thunder", "fireworks":
        emit(
          Cue(
            sound.identifier.replacingOccurrences(of: "_", with: " "),
            start: result.timeRange.start.seconds, end: result.timeRange.end.seconds))
      default: continue
      }
    }
  }
}

private struct Word: Encodable, Sendable {
  let summary: String
  let startMs: Int
  let endMs: Int
  let confidence: Double

  init(_ text: String, start: Double, end: Double, confidence: Double) {
    summary = text.trimmingCharacters(in: .whitespacesAndNewlines)
    startMs = max(0, Int((start * 1000).rounded()))
    endMs = Int((end * 1000).rounded())
    self.confidence = confidence
  }
}

private struct Transcript: Encodable {
  let type = "transcript"
  let locale: String
  let words: [Word]
}

/// Try only installed models, once per language. Later parts ask for the winning locale alone.
func transcribe(_ file: URL, language: String) async {
  let requested = language == "auto" ? Locale.preferredLanguages + ["en-US", "pl-PL"] : [language]
  var seen = Set<String>()
  var tried = 0
  for identifier in requested {
    let locale = Locale(identifier: identifier.replacingOccurrences(of: "-", with: "_"))
    guard let code = locale.language.languageCode?.identifier, seen.insert(code).inserted else {
      continue
    }
    if let transcript = try? await recognize(file, locale: locale) {
      emit(transcript)
      tried += 1
      if tried == 3 { break }
    }
  }
}

#if compiler(>=6.2)
  @available(macOS 26, *)
  private func words(in text: AttributedString) -> [Word] {
    text.runs.compactMap { run in
      guard let time = run.audioTimeRange else { return nil }
      return Word(
        String(text[run.range].characters), start: time.start.seconds,
        end: time.end.seconds, confidence: run.transcriptionConfidence ?? 0)
    }
  }
#endif

private func recognize(_ file: URL, locale: Locale) async throws -> Transcript? {
  #if compiler(>=6.2)
    if #available(macOS 26, *) {
      let code = locale.language.languageCode
      func installed(_ locales: [Locale]) -> Locale? {
        locales.first { $0 == locale } ?? locales.first { $0.language.languageCode == code }
      }
      var result: [Word] = []
      if let local = installed(await SpeechTranscriber.installedLocales) {
        let transcriber = SpeechTranscriber(
          locale: local, transcriptionOptions: [],
          reportingOptions: [], attributeOptions: [.audioTimeRange, .transcriptionConfidence])
        let analyzer = SpeechAnalyzer(modules: [transcriber])
        try await analyzer.start(
          inputAudioFile: AVAudioFile(forReading: file), finishAfterFile: true)
        for try await part in transcriber.results { result += words(in: part.text) }
        return Transcript(locale: local.identifier, words: result)
      }
      if let local = installed(await DictationTranscriber.installedLocales) {
        let transcriber = DictationTranscriber(
          locale: local, contentHints: [], transcriptionOptions: [],
          reportingOptions: [], attributeOptions: [.audioTimeRange, .transcriptionConfidence])
        let analyzer = SpeechAnalyzer(modules: [transcriber])
        try await analyzer.start(
          inputAudioFile: AVAudioFile(forReading: file), finishAfterFile: true)
        for try await part in transcriber.results { result += words(in: part.text) }
        return Transcript(locale: local.identifier, words: result)
      }
    }
  #endif

  guard let recognizer = SFSpeechRecognizer(locale: locale),
    recognizer.locale.language.languageCode == locale.language.languageCode,
    recognizer.supportsOnDeviceRecognition
  else { return nil }
  var permission = SFSpeechRecognizer.authorizationStatus()
  if permission == .notDetermined {
    permission = await withCheckedContinuation { continuation in
      SFSpeechRecognizer.requestAuthorization { continuation.resume(returning: $0) }
    }
  }
  guard permission == .authorized else { return nil }
  let request = SFSpeechURLRecognitionRequest(url: file)
  request.requiresOnDeviceRecognition = true
  request.shouldReportPartialResults = false
  request.addsPunctuation = true
  let (results, continuation) = AsyncStream<[Word]>.makeStream()
  let task = recognizer.recognitionTask(with: request) { result, error in
    if let result, result.isFinal {
      continuation.yield(
        result.bestTranscription.segments.map {
          Word(
            $0.substring, start: $0.timestamp, end: $0.timestamp + $0.duration,
            confidence: Double($0.confidence))
        })
      continuation.finish()
    } else if error != nil {
      continuation.finish()
    }
  }
  defer { task.cancel() }
  for await words in results {
    return Transcript(locale: recognizer.locale.identifier, words: words)
  }
  return nil
}
