@preconcurrency import AVFoundation
import CoreText

/// One bounded part of either a Photos composition or a file. All reported times are
/// relative to the part, including the labels the model reads.
private struct SampleMessage: Encodable {
  let type = "sample"
  let sheets: [[Int]]
  let changes: [Int]
  let framesPerSecond: Double?
  let hasAudio: Bool
  let audioLeadMs: Int
}

private struct Frame {
  let ms: Int
  let image: CGImage

  /// Mean absolute RGB difference on a tiny copy. Colour matters even on a cut
  /// between two equally bright shots.
  func signature() -> [UInt8] {
    var pixels = [UInt8](repeating: 0, count: 32 * 18 * 4)
    pixels.withUnsafeMutableBytes { bytes in
      let context = CGContext(
        data: bytes.baseAddress, width: 32, height: 18, bitsPerComponent: 8, bytesPerRow: 32 * 4,
        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
      context?.interpolationQuality = .low
      context?.draw(image, in: CGRect(x: 0, y: 0, width: 32, height: 18))
    }
    return pixels
  }
}

private func changes(in frames: [Frame]) -> [Int] {
  var previous: [UInt8] = []
  var scores: [(index: Int, score: Int)] = []
  for (index, frame) in frames.enumerated() {
    let pixels = frame.signature()
    if !previous.isEmpty {
      var difference = 0
      for i in pixels.indices { difference += abs(Int(previous[i]) - Int(pixels[i])) }
      scores.append((index, difference / (32 * 18 * 3)))
    }
    previous = pixels
  }
  // Prefer sudden jumps over continuous camera motion. Limit extra pictures even on a strobe.
  let baseline = scores.map(\.score).sorted().dropFirst(scores.count / 2).first ?? 0
  return scores.filter { $0.score >= max(6, baseline * 3) }
    .sorted { $0.score > $1.score }.prefix(10).map(\.index).sorted()
}

func sample(
  _ video: AVAsset, start: Int, length: Int, interval: Int, maxPixels: Int, folder: URL
) async throws {
  guard let track = try await video.loadTracks(withMediaType: .video).first else {
    throw Failure(.unreadable, "The file has no video")
  }
  let (range, rate) = try await track.load(.timeRange, .nominalFrameRate)
  let generator = frameGenerator(video, maxPixels: maxPixels)
  let step = interval == 1000 ? 250 : interval
  let offset = CMTime(value: Int64(start), timescale: 1000)
  let last = max(
    range.start, range.end - CMTime(seconds: 1 / Double(max(1, rate)), preferredTimescale: 60000))
  var positions = Array(stride(from: 0, to: length, by: step))
  if length - (positions.last ?? 0) > 125 { positions.append(length - 1) }
  let times = positions.map {
    min(last, max(range.start, offset + CMTime(value: Int64($0), timescale: 1000)))
  }
  var frames: [Frame] = []
  for await result in generator.images(for: times) {
    if case .success(_, let image, let actual) = result {
      frames.append(
        Frame(ms: max(0, Int(((actual - offset).seconds * 1000).rounded())), image: image))
    }
  }
  frames.sort { $0.ms < $1.ms }
  // Don't mark a part described if decoding stopped after only a few pictures.
  guard frames.count >= (length + interval - 1) / interval else {
    throw Failure(.unreadable, "Too few pictures could be read from the video")
  }
  let edges = step == interval ? [] : changes(in: frames)
  var picked = Set(edges + edges.map { $0 - 1 })
  var next = 0
  for (i, frame) in frames.enumerated() where frame.ms >= next {
    picked.insert(i)
    next += interval
  }
  picked.insert(frames.count - 1)
  let selected = picked.sorted().map { frames[$0] }
  var sheets: [[Int]] = []
  for i in stride(from: 0, to: selected.count, by: 16) {
    let tiles = selected[i..<min(i + 16, selected.count)]
    try sheet(tiles, to: folder.appending(component: "\(sheets.count).jpg"))
    sheets.append(tiles.map(\.ms))
  }
  // Recognizers punctuate the end of a file even in mid-sentence. Give them
  // context on both sides of a part, then keep only the words in its own minute.
  let context = 1500
  let lead = min(context, start)
  let window = CMTimeRange(
    start: CMTime(value: Int64(start - lead), timescale: 1000),
    duration: CMTime(value: Int64(length + lead + context), timescale: 1000))
  let audio = try? await extractAudio(
    video, window: window, to: folder.appending(component: "sound.caf"))
  emit(
    SampleMessage(
      sheets: sheets, changes: edges.map { frames[$0].ms },
      framesPerSecond: rate > 0 ? Double(rate) : nil, hasAudio: audio == true, audioLeadMs: lead))
}

private func sheet(_ tiles: ArraySlice<Frame>, to file: URL) throws {
  guard let first = tiles.first else { return }
  let w = max(120, first.image.width)
  let h = first.image.height + 30
  let columns = min(4, tiles.count)
  let width = w * columns
  let height = h * ((tiles.count + columns - 1) / columns)
  guard
    let context = CGContext(
      data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
      space: CGColorSpace(name: CGColorSpace.sRGB)!,
      bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
  else { throw Failure(.unreadable, "The sheet is too large") }
  let font = CTFontCreateWithName("Menlo-Bold" as CFString, 21, nil)
  for (i, frame) in tiles.enumerated() {
    let x = i % columns * w
    let y = height - (i / columns + 1) * h
    context.draw(
      frame.image,
      in: CGRect(
        x: x + (w - first.image.width) / 2, y: y + 30, width: first.image.width, height: h - 30))
    let label = NSAttributedString(
      string: "\(frame.ms) ms",
      attributes: [
        .init(kCTFontAttributeName as String): font,
        .init(kCTForegroundColorAttributeName as String): CGColor(gray: 1, alpha: 1),
      ])
    context.textPosition = CGPoint(x: x + 5, y: y + 7)
    CTLineDraw(CTLineCreateWithAttributedString(label), context)
  }
  guard let image = context.makeImage() else { throw Failure(.unreadable, "Cannot draw frames") }
  _ = try writeJPEG(image, maxPixels: max(width, height), to: file)
}
