// Cuts people out of their portraits with the Mac's own Vision, for After Dark, where they stand in the room.
// Needs macOS 14. Used by scripts/art/standing.mts: swift cut.swift in.png out.png [in.png out.png ...]
import Foundation
import Vision
import CoreImage
import CoreImage.CIFilterBuiltins
let ctx = CIContext()
let a = CommandLine.arguments
for i in stride(from: 1, to: a.count, by: 2) {
  let img = CIImage(contentsOf: URL(fileURLWithPath: a[i]))!
  let req = VNGenerateForegroundInstanceMaskRequest(), h = VNImageRequestHandler(ciImage: img)
  try h.perform([req])
  guard let r = req.results?.first else { print("none", a[i]); continue }
  let buf = try r.generateMaskedImage(ofInstances: r.allInstances, from: h, croppedToInstancesExtent: false)
  try ctx.writePNGRepresentation(of: CIImage(cvPixelBuffer: buf), to: URL(fileURLWithPath: a[i+1]), format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
  print("ok", a[i+1], r.allInstances.count)
}
