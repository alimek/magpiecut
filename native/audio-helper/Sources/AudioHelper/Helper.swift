import Foundation

/// Speaks text with the voices of macOS and reads recordings and music files for MagpieCut.
///
/// Every answer is one JSON object per line on stdout. A failure is a last line of type `error`
/// and exit code 1. Nothing here plays sound, listens to the microphone or uses the network.
@main
struct Helper {
  static func main() async {
    do {
      let arguments = try Arguments(CommandLine.arguments.dropFirst())
      try await run(arguments)
    } catch {
      let failure = Failure(describing: error)
      emit(ErrorMessage(code: failure.code, message: failure.message))
      exit(1)
    }
  }

  private static func run(_ arguments: Arguments) async throws {
    switch arguments.command {
    case "voices": listVoices()
    case "speak":
      // The text comes on stdin. Other users of this Mac can see the arguments of a process.
      let data = try FileHandle.standardInput.readToEnd() ?? Data()
      guard let text = String(data: data, encoding: .utf8) else {
        throw Failure(.invalidArguments, "The text is not UTF-8")
      }
      emit(
        try await speak(text, voice: arguments.text("voice"), to: arguments.file("output")))
    case "own-voice":
      emit(try await readVoice(arguments.file("path"), to: arguments.file("output")))
    case "music":
      emit(try readMusic(arguments.file("path"), wav: arguments.file("wav")))
    case "sounds":
      try classify(arguments.file("path"))
    case "words":
      try await transcribe(arguments.file("path"), language: arguments.text("language"))
    case "levels":
      emit(try readLevels(arguments.file("path")))
    default: throw Failure(.invalidArguments, "Unknown command \(arguments.command)")
    }
  }
}
