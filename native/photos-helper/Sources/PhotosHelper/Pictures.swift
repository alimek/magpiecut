import AVFoundation
import AppKit
import Foundation
import ImageIO
@preconcurrency import Photos
import UniformTypeIdentifiers

// MARK: - From Photos

func libraryPreview(of asset: PHAsset, maxPixels: Int, mayDownload: Bool) async throws -> CGImage {
  let scale = min(1, Double(maxPixels) / Double(max(asset.pixelWidth, asset.pixelHeight, 1)))
  let size = CGSize(
    width: (Double(asset.pixelWidth) * scale).rounded(.up),
    height: (Double(asset.pixelHeight) * scale).rounded(.up))

  // Each of these modes answers exactly once. The fast one settles for a smaller picture, which is
  // often all there is on a Mac that keeps its originals in iCloud.
  let sharp = await requestImage(asset, size, .highQualityFormat, mayDownload: mayDownload)
  if let image = sharp.image { return image }
  if mayDownload {
    throw Failure(.downloadFailed, sharp.problem ?? "Photos could not download the picture")
  }
  let fast = await requestImage(asset, size, .fastFormat, mayDownload: false)
  guard let image = fast.image else {
    throw Failure(.notOnThisMac, "Photos has no preview of this item on this Mac")
  }
  return image
}

/// Says which items `libraryPreview` can show without a download. Asking for all of them in one run
/// takes a fraction of the time of a preview each, so a film from iCloud opens at once.
func listPictures(local: [String]) async throws {
  try requireAccess()
  let assets = fetchAssets(local)
  // More requests at once than this only wait for each other inside Photos.
  let atOnce = 32
  for start in stride(from: 0, to: assets.count, by: atOnce) {
    await withTaskGroup(of: Void.self) { group in
      for asset in assets[start..<min(start + atOnce, assets.count)] {
        group.addTask {
          let size = CGSize(width: 64, height: 64)
          let answer = await requestImage(asset, size, .fastFormat, mayDownload: false)
          if answer.image != nil {
            emit(HasPictureMessage(localIdentifier: asset.localIdentifier))
          }
        }
      }
    }
  }
}

private func requestImage(
  _ asset: PHAsset, _ size: CGSize, _ mode: PHImageRequestOptionsDeliveryMode, mayDownload: Bool
) async -> (image: CGImage?, problem: String?) {
  let options = PHImageRequestOptions()
  options.deliveryMode = mode
  options.resizeMode = .exact
  options.isNetworkAccessAllowed = mayDownload
  return await withCheckedContinuation { continuation in
    PHImageManager.default().requestImage(
      for: asset, targetSize: size, contentMode: .aspectFit, options: options
    ) { image, info in
      continuation.resume(
        returning: (
          image?.cgImage(forProposedRect: nil, context: nil, hints: nil),
          (info?[PHImageErrorKey] as? any Error)?.localizedDescription
        ))
    }
  }
}

func libraryVideo(of asset: PHAsset, mayDownload: Bool) async throws -> AVAsset {
  guard asset.mediaType == .video else {
    throw Failure(.unreadable, "Only videos have frames")
  }
  let options = PHVideoRequestOptions()
  options.isNetworkAccessAllowed = mayDownload
  options.deliveryMode = mayDownload ? .highQualityFormat : .automatic
  options.version = playsUnlikeItsFile(asset) ? .original : .current

  let answer = await withCheckedContinuation { continuation in
    PHImageManager.default().requestAVAsset(forVideo: asset, options: options) { video, _, info in
      let problem = (info?[PHImageErrorKey] as? any Error)?.localizedDescription
      continuation.resume(returning: VideoAnswer(video: video, problem: problem))
    }
  }
  if let video = answer.video { return video }
  throw mayDownload
    ? Failure(.downloadFailed, answer.problem ?? "Photos could not download the video")
    : Failure(.notOnThisMac, "The video is only in iCloud")
}

/// Unchecked because `AVAsset` is not marked `Sendable`. Photos hands it over and keeps no use of it.
private struct VideoAnswer: @unchecked Sendable {
  let video: AVAsset?
  let problem: String?
}

/// Photos plays slow motion by stretching time and keeps no file of the result. A copy gets the
/// real file, so frames have to come from it too, or their times would not match.
private func playsUnlikeItsFile(_ asset: PHAsset) -> Bool {
  let types = PHAssetResource.assetResources(for: asset).map(\.type)
  return types.contains(.adjustmentData) && !types.contains(.fullSizeVideo)
}

// MARK: - From disk

func fileVideo(_ file: URL) throws -> AVAsset {
  try requireFile(file)
  return AVURLAsset(url: file)
}

private func requireFile(_ file: URL) throws {
  guard FileManager.default.isReadableFile(atPath: file.path) else {
    throw Failure(.assetNotFound, "The file is gone or cannot be opened")
  }
}

func filePreview(_ file: URL, maxPixels: Int) async throws -> CGImage {
  try requireFile(file)
  guard let picture = pictureSource(file) else {
    return try await frameGenerator(AVURLAsset(url: file), maxPixels: maxPixels).firstFrame()
  }
  let options: [CFString: Any] = [
    kCGImageSourceCreateThumbnailFromImageAlways: true,
    kCGImageSourceCreateThumbnailWithTransform: true,
    kCGImageSourceThumbnailMaxPixelSize: maxPixels,
  ]
  let index = CGImageSourceGetPrimaryImageIndex(picture)
  guard
    let image = CGImageSourceCreateThumbnailAtIndex(picture, index, options as CFDictionary)
  else { throw Failure(.unreadable, "The picture cannot be read") }
  return image
}

/// Tells pictures from everything else, and reports what the picture file says about itself.
func inspectPictures(paths: [String]) {
  for path in paths {
    if let message = inspectPicture(path) {
      emit(message)
    } else {
      emit(NotPictureMessage(path: path))
    }
  }
}

private func inspectPicture(_ path: String) -> PictureMessage? {
  guard let source = pictureSource(URL(fileURLWithPath: path)) else { return nil }
  let index = CGImageSourceGetPrimaryImageIndex(source)
  guard
    let properties = CGImageSourceCopyPropertiesAtIndex(source, index, nil) as? [CFString: Any],
    let width = properties[kCGImagePropertyPixelWidth] as? Int,
    let height = properties[kCGImagePropertyPixelHeight] as? Int
  else { return nil }
  // Orientations 5 to 8 are the ones turned by 90 degrees.
  let isTurned = (properties[kCGImagePropertyOrientation] as? Int ?? 1) >= 5
  let capture = captureDate(properties[kCGImagePropertyExifDictionary] as? [CFString: Any] ?? [:])
  return PictureMessage(
    path: path,
    width: isTurned ? height : width,
    height: isTurned ? width : height,
    capturedAt: capture?.instant, cameraTime: capture?.cameraTime,
    location: place(properties[kCGImagePropertyGPSDictionary] as? [CFString: Any] ?? [:]))
}

private func pictureSource(_ file: URL) -> CGImageSource? {
  guard
    let source = CGImageSourceCreateWithURL(file as CFURL, nil),
    let identifier = CGImageSourceGetType(source) as String?,
    UTType(identifier)?.conforms(to: .image) == true,
    CGImageSourceGetCount(source) > 0
  else { return nil }
  return source
}

private func captureDate(_ exif: [CFString: Any]) -> (instant: String, cameraTime: String?)? {
  guard let taken = exif[kCGImagePropertyExifDateTimeOriginal] as? String else { return nil }
  let formatter = DateFormatter()
  formatter.locale = Locale(identifier: "en_US_POSIX")
  if let offset = exif[kCGImagePropertyExifOffsetTimeOriginal] as? String {
    formatter.dateFormat = "yyyy:MM:dd HH:mm:ssxxx"
    if let date = formatter.date(from: taken + offset) { return (date.formatted(.iso8601), nil) }
  }
  // Preserve the existing date filter for unzoned EXIF, but give the model only the camera clock.
  formatter.dateFormat = "yyyy:MM:dd HH:mm:ss"
  guard let date = formatter.date(from: taken) else { return nil }
  formatter.dateFormat = "yyyy-MM-dd HH:mm:ss"
  return (date.formatted(.iso8601), formatter.string(from: date))
}

private func place(_ gps: [CFString: Any]) -> Place? {
  guard
    let latitude = gps[kCGImagePropertyGPSLatitude] as? Double,
    let longitude = gps[kCGImagePropertyGPSLongitude] as? Double
  else { return nil }
  let isSouth = gps[kCGImagePropertyGPSLatitudeRef] as? String == "S"
  let isWest = gps[kCGImagePropertyGPSLongitudeRef] as? String == "W"
  return Place(latitude: isSouth ? -latitude : latitude, longitude: isWest ? -longitude : longitude)
}

// MARK: - Frames

func writeFrames(of video: AVAsset, atMs times: [Int], maxPixels: Int, to folder: URL) async throws
{
  let generator = frameGenerator(video, maxPixels: maxPixels)
  let lastFrame: CMTime
  let framesPerSecond: Double?
  do {
    guard let track = try await video.loadTracks(withMediaType: .video).first else {
      throw Failure(.unreadable, "The file has no video")
    }
    let (range, frameRate) = try await track.load(.timeRange, .nominalFrameRate)
    framesPerSecond = frameRate > 0 ? Double(frameRate) : nil
    let frame = CMTime(seconds: 1 / (framesPerSecond ?? 25), preferredTimescale: 600)
    lastFrame = max(.zero, range.end - frame)
  } catch let failure as Failure {
    throw failure
  } catch {
    throw Failure(.unreadable, error.localizedDescription)
  }

  for atMs in times {
    // A time past the end gets the last frame, so rounding at the end of a video never fails.
    let time = min(CMTime(value: CMTimeValue(atMs), timescale: 1000), lastFrame)
    let image = try await generator.frame(at: time)
    var message = try writeJPEG(
      image, maxPixels: maxPixels, to: folder.appending(component: "\(atMs).jpg"))
    message.atMs = atMs
    message.framesPerSecond = framesPerSecond
    emit(message)
  }
}

func frameGenerator(_ video: AVAsset, maxPixels: Int) -> AVAssetImageGenerator {
  let generator = AVAssetImageGenerator(asset: video)
  generator.appliesPreferredTrackTransform = true
  generator.maximumSize = CGSize(width: maxPixels, height: maxPixels)
  generator.requestedTimeToleranceBefore = .zero
  generator.requestedTimeToleranceAfter = .zero
  if #available(macOS 15, *) { generator.dynamicRangePolicy = .forceSDR }
  return generator
}

extension AVAssetImageGenerator {
  fileprivate func frame(at time: CMTime) async throws -> CGImage {
    do {
      return try await image(at: time).image
    } catch {
      throw Failure(.unreadable, error.localizedDescription)
    }
  }

  /// Some videos start a little after zero, and an exact request for zero would then fail.
  fileprivate func firstFrame() async throws -> CGImage {
    requestedTimeToleranceAfter = .positiveInfinity
    return try await frame(at: .zero)
  }
}

// MARK: - Writing

/// Everything we write is an sRGB JPEG no larger than asked, which every AI tool can open.
func writeJPEG(_ image: CGImage, maxPixels: Int, to file: URL) throws -> ImageMessage {
  let scale = min(1, Double(maxPixels) / Double(max(image.width, image.height)))
  let width = max(1, Int((Double(image.width) * scale).rounded()))
  let height = max(1, Int((Double(image.height) * scale).rounded()))
  let data = NSMutableData()
  guard
    let context = CGContext(
      data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
      space: CGColorSpace(name: CGColorSpace.sRGB)!,
      bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
  else { throw Failure(.unreadable, "The picture is too large") }
  context.interpolationQuality = .high
  let bounds = CGRect(x: 0, y: 0, width: width, height: height)
  // JPEG has no transparency, and see-through parts would turn black.
  context.setFillColor(CGColor(gray: 1, alpha: 1))
  context.fill(bounds)
  context.draw(image, in: bounds)
  guard
    let picture = context.makeImage(),
    let destination = CGImageDestinationCreateWithData(
      data, UTType.jpeg.identifier as CFString, 1, nil)
  else { throw Failure(.unreadable, "The picture cannot be converted") }
  let quality = [kCGImageDestinationLossyCompressionQuality: 0.8]
  CGImageDestinationAddImage(destination, picture, quality as CFDictionary)
  guard CGImageDestinationFinalize(destination) else {
    throw Failure(.unreadable, "The picture cannot be converted")
  }
  do {
    try (data as Data).write(to: file, options: .atomic)
  } catch {
    throw Failure(.writeFailed, error.localizedDescription)
  }
  return ImageMessage(path: file.path, width: width, height: height)
}
