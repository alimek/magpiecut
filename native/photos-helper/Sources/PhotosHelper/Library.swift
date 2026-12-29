import Foundation
@preconcurrency import Photos

typealias LibraryAsset = PHAsset

// MARK: - Access

func reportAccess() {
  emit(AccessMessage(access: name(of: PHPhotoLibrary.authorizationStatus(for: .readWrite))))
}

/// PhotoKit has no read-only access: `readWrite` is the level that allows reading.
func requestAccess() async {
  emit(AccessMessage(access: name(of: await PHPhotoLibrary.requestAuthorization(for: .readWrite))))
}

private func name(of status: PHAuthorizationStatus) -> String {
  switch status {
  case .authorized: "granted"
  case .limited: "limited"
  case .notDetermined: "notDetermined"
  default: "denied"
  }
}

/// Any fetch would show the permission prompt when access was never decided, so ask first.
func requireAccess() throws {
  switch PHPhotoLibrary.authorizationStatus(for: .readWrite) {
  case .authorized, .limited: return
  default: throw Failure(.accessDenied, "MagpieCut has no access to Photos")
  }
}

// MARK: - Albums

func listAlbums() throws {
  try requireAccess()
  let collections = [
    PHAssetCollection.fetchAssetCollections(
      with: .smartAlbum, subtype: .smartAlbumUserLibrary, options: nil),
    PHAssetCollection.fetchAssetCollections(
      with: .smartAlbum, subtype: .smartAlbumFavorites, options: nil),
    PHAssetCollection.fetchAssetCollections(with: .album, subtype: .any, options: nil),
  ].flatMap(all)

  let albums = collections.compactMap { collection -> (PHAssetCollection, Int, PHAsset?)? in
    let assets = PHAsset.fetchAssets(in: collection, options: mediaOptions())
    guard assets.count > 0 else { return nil }
    let key = PHAsset.fetchKeyAssets(in: collection, options: mediaOptions())?.firstObject
    return (collection, assets.count, key ?? assets.firstObject)
  }
  let cloud = cloudIdentifiers(for: albums.compactMap { $0.2?.localIdentifier })

  for (collection, count, cover) in albums {
    emit(
      AlbumMessage(
        id: collection.localIdentifier,
        title: collection.localizedTitle ?? "",
        assetCount: count,
        cover: cover.map {
          Identifiers(
            localIdentifier: $0.localIdentifier, cloudIdentifier: cloud[$0.localIdentifier])
        }))
  }
}

// Only user-created collections can supply context. Favourites and the camera roll
// can also be chosen in the picker, but their titles say nothing about the occasion.
private func userAlbum(_ collection: PHAssetCollection) -> String? {
  guard collection.assetCollectionType == .album else { return nil }
  switch collection.assetCollectionSubtype {
  case .albumRegular, .albumSyncedAlbum, .albumCloudShared:
    return collection.localizedTitle
  default: return nil
  }
}

func listAlbum(id: String, context: Bool) async throws {
  try requireAccess()
  let found = PHAssetCollection.fetchAssetCollections(withLocalIdentifiers: [id], options: nil)
  guard let collection = found.firstObject else {
    throw Failure(.albumNotFound, "The album is no longer in Photos")
  }
  let assets = all(PHAsset.fetchAssets(in: collection, options: mediaOptions(context: context)))
  let titles = [userAlbum(collection)].compactMap { $0 }
  await emitAssets(assets, albums: context ? { _ in titles } : nil)
}

// MARK: - Items

/// Lists items by identifier. Items that are gone are left out.
func listAssets(local: [String], cloud: [String]) async throws {
  try requireAccess()
  var requested: [String: [String]] = [:]
  for id in local { requested[id, default: []].append(id) }
  for (cloudID, localID) in localIdentifiers(for: cloud) {
    requested[localID, default: []].append(cloudID)
  }
  await emitAssets(fetchAssets(Array(requested.keys)), requestedAs: requested)
}

/// The local identifier is quick to look up but belongs to one Mac. The cloud one finds the same
/// item after the user has moved to another.
func findAsset(local: String, cloud: String?) throws -> PHAsset {
  try requireAccess()
  if let asset = fetchAssets([local]).first { return asset }
  if let cloud, let moved = localIdentifiers(for: [cloud])[cloud],
    let asset = fetchAssets([moved]).first
  {
    return asset
  }
  throw Failure(.assetNotFound, "The item is no longer in Photos")
}

private func emitAssets(
  _ assets: [PHAsset], requestedAs: [String: [String]] = [:],
  albums: ((String) -> [String])? = nil
) async {
  // PhotoKit asks for one large lookup of cloud identifiers instead of many small ones.
  let cloud = cloudIdentifiers(for: assets.map(\.localIdentifier))
  let batchSize = 32
  for start in stride(from: 0, to: assets.count, by: batchSize) {
    let batch = Array(assets[start..<min(start + batchSize, assets.count)])
    let messages = await withTaskGroup(of: (Int, AssetMessage).self) { group in
      for (index, asset) in batch.enumerated() {
        let id = asset.localIdentifier
        let titles = albums?(id)
        group.addTask {
          let message = await describe(
            asset, cloudIdentifier: cloud[id], requestedAs: requestedAs[id] ?? [], albums: titles)
          return (index, message)
        }
      }
      return await group.reduce(into: []) { $0.append($1) }
    }
    for (_, message) in messages.sorted(by: { $0.0 < $1.0 }) { emit(message) }
  }
}

private func describe(
  _ asset: PHAsset, cloudIdentifier: String?, requestedAs: [String], albums: [String]?
) async -> AssetMessage {
  var resources: [AssetMessage.Resource] = []
  for (role, resource) in contentResources(of: asset) {
    resources.append(
      .init(
        role: role, filename: resource.originalFilename, isLocal: await isOnThisMac(resource)))
  }
  var context = albums.map { PhotoContext(albums: $0) }
  // Photos 9xx ships with the macOS 27 SDK. The deployment target remains macOS 15.
  #if canImport(Photos, _version: 900)
    if #available(macOS 27, *), context != nil {
      let metadata = asset.extendedMetadata
      context?.caption = metadata.caption
      context?.keywords = metadata.keywords.isEmpty ? nil : metadata.keywords
    }
  #endif
  return AssetMessage(
    context: context,
    localIdentifier: asset.localIdentifier,
    cloudIdentifier: cloudIdentifier,
    requestedAs: requestedAs,
    isVideo: asset.mediaType == .video,
    isLivePhoto: asset.mediaSubtypes.contains(.photoLive),
    width: asset.pixelWidth,
    height: asset.pixelHeight,
    durationSeconds: asset.duration,
    capturedAt: asset.creationDate?.formatted(.iso8601),
    isFavorite: asset.isFavorite,
    location: asset.location.map {
      Place(latitude: $0.coordinate.latitude, longitude: $0.coordinate.longitude)
    },
    resources: resources)
}

// MARK: - Fetching

private func mediaOptions(context: Bool = false) -> PHFetchOptions {
  let options = PHFetchOptions()
  #if canImport(Photos, _version: 900)
    if #available(macOS 27, *) { options.prefetchAssetExtendedMetadata = context }
  #endif
  options.includeAssetSourceTypes = [.typeUserLibrary, .typeCloudShared, .typeiTunesSynced]
  options.predicate = NSPredicate(
    format: "mediaType == %d OR mediaType == %d",
    PHAssetMediaType.image.rawValue, PHAssetMediaType.video.rawValue)
  return options
}

func fetchAssets(_ localIdentifiers: [String]) -> [PHAsset] {
  all(PHAsset.fetchAssets(withLocalIdentifiers: localIdentifiers, options: mediaOptions()))
}

private func all<Item: AnyObject>(_ result: PHFetchResult<Item>) -> [Item] {
  result.objects(at: IndexSet(integersIn: 0..<result.count))
}

private func cloudIdentifiers(for local: [String]) -> [String: String] {
  guard !local.isEmpty else { return [:] }
  return PHPhotoLibrary.shared().cloudIdentifierMappings(forLocalIdentifiers: local)
    .compactMapValues { try? $0.get().stringValue }
}

private func localIdentifiers(for cloud: [String]) -> [String: String] {
  guard !cloud.isEmpty else { return [:] }
  let requested = Dictionary(
    cloud.map { (PHCloudIdentifier(stringValue: $0), $0) }, uniquingKeysWith: { first, _ in first })
  var found: [String: String] = [:]
  let mappings = PHPhotoLibrary.shared().localIdentifierMappings(for: Array(requested.keys))
  for (identifier, result) in mappings {
    guard let id = requested[identifier] else { continue }
    switch result {
    case .success(let local): found[id] = local
    case .failure(let error):
      // Several items with the same content: any of them is the footage the user chose.
      let matches = (error as NSError).userInfo[PHLocalIdentifiersErrorKey] as? [String]
      found[id] = matches?.min()
    }
  }
  return found
}

func listLibrary() async throws {
  try requireAccess()
  // One fetch per album, never a membership query per picture. Only a whole-library
  // scan visits albums other than the ones selected individually.
  var albums: [String: [String]] = [:]
  let collections = PHAssetCollection.fetchAssetCollections(
    with: .album, subtype: .any, options: nil)
  for collection in all(collections) {
    guard let title = userAlbum(collection) else { continue }
    for asset in all(PHAsset.fetchAssets(in: collection, options: mediaOptions())) {
      albums[asset.localIdentifier, default: []].append(title)
    }
  }
  await emitAssets(all(PHAsset.fetchAssets(with: mediaOptions(context: true)))) {
    albums[$0] ?? []
  }
}

private final class Observer: NSObject, PHPhotoLibraryChangeObserver {
  func photoLibraryDidChange(_ change: PHChange) {
    emit(ChangeMessage())
  }
}

func watchPhotos() async throws {
  try requireAccess()
  let observer = Observer()
  let library = PHPhotoLibrary.shared()
  library.register(observer)
  defer { library.unregisterChangeObserver(observer) }
  // Also exit if the app crashed and nobody is reading our output any more.
  while getppid() != 1 {
    try await Task.sleep(for: .seconds(5))
  }
}
