import Foundation

/// Reading a placeholder would start an iCloud Drive download. Check metadata only, and never
/// follow a link out of a chosen directory. The stamp matches the one used by saved films.
func listFiles(at root: String, folder: Bool) throws {
  var info = stat()
  guard lstat(root, &info) == 0, info.st_flags & UInt32(SF_DATALESS) == 0 else {
    throw Failure(.assetNotFound, "The source is unavailable")
  }
  if !folder {
    guard info.st_mode & S_IFMT == S_IFREG else {
      throw Failure(.assetNotFound, "The file is unavailable")
    }
    emit(FileMessage(path: root, stamp: "\(info.st_size):\(info.st_mtimespec.tv_sec)"))
    return
  }
  guard info.st_mode & S_IFMT == S_IFDIR,
    let files = FileManager.default.enumerator(
      at: URL(fileURLWithPath: root), includingPropertiesForKeys: nil,
      options: [.skipsHiddenFiles, .skipsPackageDescendants])
  else { throw Failure(.assetNotFound, "The folder is unavailable") }
  for case let file as URL in files {
    guard lstat(file.path, &info) == 0, info.st_flags & UInt32(SF_DATALESS) == 0 else {
      files.skipDescendants()
      continue
    }
    if info.st_mode & S_IFMT == S_IFREG {
      emit(FileMessage(path: file.path, stamp: "\(info.st_size):\(info.st_mtimespec.tv_sec)"))
    }
  }
}
