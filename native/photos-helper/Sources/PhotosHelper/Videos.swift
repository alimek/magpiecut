import AVFoundation
import Foundation
import UniformTypeIdentifiers

/// Reports what macOS knows about each video file, or why it can't play it.
func inspectVideos(paths: [String]) async {
  for path in paths {
    do {
      emit(try await inspectVideo(path))
    } catch {
      emit(NotVideoMessage(path: path, reason: Failure(describing: error).message))
    }
  }
}

private func inspectVideo(_ path: String) async throws -> VideoMessage {
  let file = URL(fileURLWithPath: path)
  // Playlists and similar formats could open other files or the network.
  guard UTType(filenameExtension: file.pathExtension)?.conforms(to: .movie) == true else {
    throw Failure(.unreadable, "Not a video file")
  }
  let video = AVURLAsset(
    url: file,
    options: [
      AVURLAssetReferenceRestrictionsKey: AVAssetReferenceRestrictions.forbidAll.rawValue
    ])
  guard let track = try await video.loadTracks(withMediaType: .video).first else {
    throw Failure(.unreadable, "The file has no video")
  }
  let (size, transform, range, nominal, shortest) = try await track.load(
    .naturalSize, .preferredTransform, .timeRange, .nominalFrameRate, .minFrameDuration)
  let shown = size.applying(transform)
  let durationMs = Int((range.duration.seconds * 1000).rounded())
  guard durationMs > 0, shown.width != 0, shown.height != 0 else {
    throw Failure(.unreadable, "The video has no length or size")
  }
  let captured = try? await video.load(.creationDate)?.load(.dateValue)
  return VideoMessage(
    path: path,
    width: Int(abs(shown.width).rounded()),
    height: Int(abs(shown.height).rounded()),
    durationMs: durationMs,
    frameRate: frameRate(nominal: Double(nominal), shortest: shortest),
    hasAudio: try await !video.loadTracks(withMediaType: .audio).isEmpty,
    capturedAt: captured?.formatted(.iso8601))
}

/// The shortest frame gives the exact rate the camera aimed for, but only counts when it is close to
/// the average.
private func frameRate(nominal: Double, shortest: CMTime) -> VideoMessage.FrameRate? {
  guard nominal > 0 else { return nil }
  if shortest.isNumeric, shortest.value > 0,
    abs(Double(shortest.timescale) / Double(shortest.value) / nominal - 1) < 0.01
  {
    let shared = commonDivisor(Int(shortest.timescale), Int(shortest.value))
    return .init(
      numerator: Int(shortest.timescale) / shared, denominator: Int(shortest.value) / shared)
  }
  return .init(numerator: Int((nominal * 1000).rounded()), denominator: 1000)
}

private func commonDivisor(_ a: Int, _ b: Int) -> Int { b == 0 ? a : commonDivisor(b, a % b) }
