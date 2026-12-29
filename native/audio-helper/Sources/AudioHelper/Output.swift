import Foundation

struct Failure: Error {
  enum Code: String, Encodable {
    case invalidArguments, nothingSpoken, tooLong, unexpected, unreadable, voiceNotFound
    case writeFailed
  }

  let code: Code
  let message: String

  init(_ code: Code, _ message: String) {
    self.code = code
    self.message = message
  }

  init(describing error: any Error) {
    self = error as? Failure ?? Failure(.unexpected, error.localizedDescription)
  }
}

struct ErrorMessage: Encodable {
  let type = "error"
  let code: Failure.Code
  let message: String
}

struct VoiceMessage: Encodable {
  enum Quality: String, Encodable {
    case standard, enhanced, premium
  }

  let type = "voice"
  let id: String
  let name: String
  let language: String
  let quality: Quality
}

struct AudioMessage: Encodable {
  let type = "audio"
  let durationMs: Int
  /// Whether `--wav` was written, because Chromium can't play the file itself.
  var converted = false
}

struct LevelsMessage: Encodable {
  let type = "levels"
  /// One number from 0 to 100 for each tenth of a second.
  let levels: [Int]
}

/// Writes one line at once.
func emit(_ message: some Encodable) {
  let encoder = JSONEncoder()
  encoder.outputFormatting = .withoutEscapingSlashes
  do {
    var line = try encoder.encode(message)
    line.append(UInt8(ascii: "\n"))
    try FileHandle.standardOutput.write(contentsOf: line)
  } catch {
    // Without a reader or a valid message there is nobody left to tell on stdout.
    FileHandle.standardError.write(Data("\(error)\n".utf8))
    exit(2)
  }
}
