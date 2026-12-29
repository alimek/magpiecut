import Foundation

/// Reads the Photos library and media files for MagpieCut.
///
/// Every answer is one JSON object per line on stdout. A failure is a last line of type `error`
/// and exit code 1. Nothing here changes the library, and only `request-access` may show the
/// system's permission prompt.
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
    case "access": reportAccess()
    case "request-access": await requestAccess()
    case "watch": try await watchPhotos()
    case "library": try await listLibrary()
    case "files": try listFiles(at: arguments.text("path"), folder: arguments.flag("folder"))
    case "albums": try listAlbums()
    case "album": try await listAlbum(id: arguments.text("id"), context: arguments.flag("context"))
    case "place": try await placeName(arguments)
    case "assets":
      try await listAssets(local: arguments.all("local"), cloud: arguments.all("cloud"))
    case "pictures": try await listPictures(local: arguments.all("local"))
    case "copy":
      try await copyResources(
        of: libraryAsset(arguments), roles: arguments.all("role"), to: arguments.file("folder"),
        mayDownload: arguments.flag("download"))
    case "inspect": inspectPictures(paths: arguments.all("path"))
    case "inspect-videos": await inspectVideos(paths: arguments.all("path"))
    case "preview": try await preview(arguments)
    case "sample", "frames": try await frames(arguments)
    default: throw Failure(.invalidArguments, "Unknown command \(arguments.command)")
    }
  }

  private static func preview(_ arguments: Arguments) async throws {
    let maxPixels = try arguments.positive("max-pixels")
    let output = try arguments.file("output")
    let image =
      if let path = arguments.all("path").first {
        try await filePreview(URL(fileURLWithPath: path), maxPixels: maxPixels)
      } else {
        try await libraryPreview(
          of: libraryAsset(arguments), maxPixels: maxPixels,
          mayDownload: arguments.flag("download"))
      }
    emit(try writeJPEG(image, maxPixels: maxPixels, to: output))
  }

  private static func frames(_ arguments: Arguments) async throws {
    let maxPixels = try arguments.positive("max-pixels")
    let folder = try arguments.file("folder")
    let times = try arguments.milliseconds("at-ms")
    let video =
      if let path = arguments.all("path").first {
        try fileVideo(URL(fileURLWithPath: path))
      } else {
        try await libraryVideo(
          of: libraryAsset(arguments), mayDownload: arguments.flag("download"))
      }
    if arguments.command == "sample" {
      try await sample(
        video, start: arguments.milliseconds("start-ms").first ?? 0,
        length: arguments.positive("length-ms"), interval: arguments.positive("interval-ms"),
        maxPixels: maxPixels, folder: folder)
    } else {
      try await writeFrames(of: video, atMs: times, maxPixels: maxPixels, to: folder)
    }
  }

  private static func libraryAsset(_ arguments: Arguments) throws -> LibraryAsset {
    try findAsset(local: arguments.text("local"), cloud: arguments.all("cloud").first)
  }
}
