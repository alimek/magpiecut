import Foundation
@preconcurrency import Photos
import os

/// The files behind an item that hold its picture or video. `fullSize…` is the edited version.
enum ResourceRole: String, Encodable {
  case photo, video, pairedVideo, fullSizePhoto, fullSizeVideo, fullSizePairedVideo

  init?(_ type: PHAssetResourceType) {
    switch type {
    case .photo: self = .photo
    case .video: self = .video
    case .pairedVideo: self = .pairedVideo
    case .fullSizePhoto: self = .fullSizePhoto
    case .fullSizeVideo: self = .fullSizeVideo
    case .fullSizePairedVideo: self = .fullSizePairedVideo
    default: return nil
    }
  }
}

func contentResources(of asset: PHAsset) -> [(ResourceRole, PHAssetResource)] {
  PHAssetResource.assetResources(for: asset).compactMap { resource in
    ResourceRole(resource.type).map { ($0, resource) }
  }
}

/// PhotoKit knows this about every resource it lists but leaves it out of its public interface.
/// Asking for the data instead takes seconds for every hundred items that are only in iCloud, so
/// that is left for a macOS without the property.
func isOnThisMac(_ resource: PHAssetResource) async -> Bool {
  if resource.responds(to: NSSelectorFromString("isLocallyAvailable")),
    let isLocal = resource.value(forKey: "locallyAvailable") as? Bool
  {
    return isLocal
  }
  return await sendsData(resource)
}

/// The first bytes without network access mean the file is here, and the request stops there.
private func sendsData(_ resource: PHAssetResource) async -> Bool {
  let options = PHAssetResourceRequestOptions()
  options.isNetworkAccessAllowed = false
  return await withCheckedContinuation { continuation in
    let probe = Probe(continuation)
    let request = PHAssetResourceManager.default().requestData(
      for: resource, options: options,
      dataReceivedHandler: { _ in probe.finish(true) },
      completionHandler: { probe.finish($0 == nil) })
    probe.started(request)
  }
}

/// Answers once and cancels the request, whichever of the two callbacks comes first.
private final class Probe: Sendable {
  private struct State {
    var isFinished = false
    var request: PHAssetResourceDataRequestID?
  }

  private let continuation: CheckedContinuation<Bool, Never>
  private let state = OSAllocatedUnfairLock(initialState: State())

  init(_ continuation: CheckedContinuation<Bool, Never>) { self.continuation = continuation }

  func started(_ request: PHAssetResourceDataRequestID) {
    let isFinished = state.withLock {
      $0.request = request
      return $0.isFinished
    }
    if isFinished { PHAssetResourceManager.default().cancelDataRequest(request) }
  }

  func finish(_ isLocal: Bool) {
    let (isFirst, request) = state.withLock { state in
      defer { state.isFinished = true }
      return (!state.isFinished, state.request)
    }
    guard isFirst else { return }
    if let request { PHAssetResourceManager.default().cancelDataRequest(request) }
    continuation.resume(returning: isLocal)
  }
}

/// Only an explicit download or an approved export may fetch missing originals.
func copyResources(of asset: PHAsset, roles: [String], to folder: URL, mayDownload: Bool)
  async throws
{
  let available = contentResources(of: asset)
  let resources = try roles.map { role in
    guard let match = available.first(where: { $0.0.rawValue == role }) else {
      throw Failure(.assetNotFound, "Photos no longer has the \(role) of this item")
    }
    return match
  }

  for (index, (role, resource)) in resources.enumerated() {
    let options = PHAssetResourceRequestOptions()
    options.isNetworkAccessAllowed = mayDownload
    options.progressHandler = { fraction in
      emit(ProgressMessage(fraction: (Double(index) + fraction) / Double(resources.count)))
    }
    do {
      try await PHAssetResourceManager.default().writeData(
        for: resource, toFile: folder.appending(component: role.rawValue), options: options)
    } catch {
      if !mayDownload, (error as? PHPhotosError)?.code == .networkAccessRequired {
        throw Failure(.notOnThisMac, "Download the original before copying it")
      }
      throw copyFailure(error)
    }
    emit(ProgressMessage(fraction: Double(index + 1) / Double(resources.count)))
  }
}

private func copyFailure(_ error: any Error) -> Failure {
  if let error = error as? PHPhotosError {
    switch error.code {
    case .accessUserDenied, .accessRestricted:
      return Failure(.accessDenied, error.localizedDescription)
    case .notEnoughSpace: return Failure(.writeFailed, error.localizedDescription)
    default: break
    }
  }
  let isFileError = [NSCocoaErrorDomain, NSPOSIXErrorDomain].contains((error as NSError).domain)
  return Failure(isFileError ? .writeFailed : .downloadFailed, error.localizedDescription)
}
