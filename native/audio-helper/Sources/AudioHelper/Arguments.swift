import Foundation

/// A command followed by `--name value` pairs.
struct Arguments {
  let command: String
  private var values: [String: String] = [:]

  init(_ raw: some Sequence<String>) throws {
    var rest = Array(raw)[...]
    guard let command = rest.popFirst() else {
      throw Failure(.invalidArguments, "No command given")
    }
    self.command = command
    while let name = rest.popFirst() {
      guard name.hasPrefix("--"), let value = rest.popFirst() else {
        throw Failure(.invalidArguments, "Expected --name value, got \(name)")
      }
      values[String(name.dropFirst(2))] = value
    }
  }

  func text(_ name: String) throws -> String {
    guard let value = values[name] else {
      throw Failure(.invalidArguments, "Missing --\(name)")
    }
    return value
  }

  func file(_ name: String) throws -> URL { URL(fileURLWithPath: try text(name)) }
}
