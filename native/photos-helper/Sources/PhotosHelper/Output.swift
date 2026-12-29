import Foundation

struct Failure: Error {
  enum Code: String, Encodable {
    case accessDenied, albumNotFound, assetNotFound, downloadFailed, invalidArguments
    case notOnThisMac, unexpected, unreadable, writeFailed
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

struct AccessMessage: Encodable {
  let type = "access"
  let access: String
}

struct AlbumMessage: Encodable {
  let type = "album"
  let id: String
  let title: String
  let assetCount: Int
  let cover: Identifiers?
}

struct Identifiers: Encodable {
  let localIdentifier: String
  let cloudIdentifier: String?
}

struct Place: Encodable {
  let latitude: Double
  let longitude: Double
}

struct PhotoContext: Encodable {
  let albums: [String]
  var caption: String?
  var keywords: [String]?
}

struct AssetMessage: Encodable {
  let context: PhotoContext?
  struct Resource: Encodable {
    let role: ResourceRole
    let filename: String
    let isLocal: Bool
  }

  let type = "asset"
  let localIdentifier: String
  let cloudIdentifier: String?
  /// The identifiers from the command line that led to this item.
  let requestedAs: [String]
  let isVideo: Bool
  let isLivePhoto: Bool
  let width: Int
  let height: Int
  let durationSeconds: Double
  let capturedAt: String?
  let isFavorite: Bool
  let location: Place?
  let resources: [Resource]
}

/// Photos can give some picture of this item without a download.
struct HasPictureMessage: Encodable {
  let type = "hasPicture"
  let localIdentifier: String
}

struct ProgressMessage: Encodable {
  let type = "progress"
  let fraction: Double
}

struct ImageMessage: Encodable {
  let type = "image"
  let path: String
  let width: Int
  let height: Int
  var atMs: Int?
  /// Of the video a frame comes from.
  var framesPerSecond: Double?
}

struct PictureMessage: Encodable {
  let type = "picture"
  let path: String
  let width: Int
  let height: Int
  let capturedAt: String?
  let cameraTime: String?
  let location: Place?
}

struct NotPictureMessage: Encodable {
  let type = "notPicture"
  let path: String
}

struct VideoMessage: Encodable {
  struct FrameRate: Encodable {
    let numerator: Int
    let denominator: Int
  }
  let type = "video"
  let path: String
  let width: Int
  let height: Int
  let durationMs: Int
  let frameRate: FrameRate?
  let hasAudio: Bool
  let capturedAt: String?
}

struct NotVideoMessage: Encodable {
  let type = "notVideo"
  let path: String
  let reason: String
}

/// Writes one line at once, so lines from concurrent work never mix.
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

struct ChangeMessage: Encodable {
  let type = "change"
}

struct FileMessage: Encodable {
  let type = "file"
  let path: String
  let stamp: String
}
