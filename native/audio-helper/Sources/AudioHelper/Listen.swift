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
    for sound in result.classifications where sound.confidence >= 0.4 {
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

func transcribe(_ file: URL, language: String) async throws {
  let locale = Locale(identifier: language == "pl" ? "pl_PL" : "en_US")
  // The newer analyzer works entirely locally without a speech service permission.
  // Never request a model download.
  #if compiler(>=6.2)
    if #available(macOS 26, *), await SpeechTranscriber.installedLocales.contains(locale) {
      let transcriber = SpeechTranscriber(
        locale: locale, transcriptionOptions: [],
        reportingOptions: [], attributeOptions: [.audioTimeRange])
      let analyzer = SpeechAnalyzer(modules: [transcriber])
      try await analyzer.start(inputAudioFile: AVAudioFile(forReading: file), finishAfterFile: true)
      for try await result in transcriber.results {
        for run in result.text.runs {
          guard let time = run.audioTimeRange else { continue }
          emit(
            Cue(
              String(result.text[run.range].characters), start: time.start.seconds,
              end: time.end.seconds))
        }
      }
      return
    }

  #endif

  guard let recognizer = SFSpeechRecognizer(locale: locale), recognizer.supportsOnDeviceRecognition
  else { return }
  var permission = SFSpeechRecognizer.authorizationStatus()
  if permission == .notDetermined {
    permission = await withCheckedContinuation { continuation in
      SFSpeechRecognizer.requestAuthorization { continuation.resume(returning: $0) }
    }
  }
  guard permission == .authorized else { return }
  let request = SFSpeechURLRecognitionRequest(url: file)
  request.requiresOnDeviceRecognition = true
  request.shouldReportPartialResults = false
  let (results, continuation) = AsyncStream<[Cue]>.makeStream()
  let task = recognizer.recognitionTask(with: request) { result, error in
    if let result, result.isFinal {
      continuation.yield(
        result.bestTranscription.segments.map {
          Cue($0.substring, start: $0.timestamp, end: $0.timestamp + $0.duration)
        })
      continuation.finish()
    } else if error != nil {
      continuation.finish()
    }
  }
  defer { task.cancel() }
  for await words in results {
    for word in words { emit(word) }
  }
}
