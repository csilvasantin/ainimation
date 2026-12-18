// Captura por USB de un único dispositivo de pantalla. No utiliza cámaras ni audio.
import Foundation
import AVFoundation
import CoreMediaIO
import CoreImage
import Darwin

func fail(_ reason:String) -> Never {
    FileHandle.standardError.write(Data((reason+"\n").utf8))
    exit(1)
}
func normalized(_ id:String)->String { id.lowercased().replacingOccurrences(of:"-",with:"") }
let id = normalized(String(data:FileHandle.standardInput.availableData,encoding:.utf8)?.trimmingCharacters(in:.whitespacesAndNewlines) ?? "")
guard id.count==24, id.allSatisfy({ $0.isHexDigit }) else {fail("Falta identificar el Duo.")}
var address=CMIOObjectPropertyAddress(mSelector:CMIOObjectPropertySelector(kCMIOHardwarePropertyAllowScreenCaptureDevices),mScope:UInt32(kCMIOObjectPropertyScopeGlobal),mElement:UInt32(kCMIOObjectPropertyElementMain))
var enabled:UInt32=1
guard CMIOObjectSetPropertyData(CMIOObjectID(kCMIOObjectSystemObject),&address,0,nil,4,&enabled)==noErr else {fail("macOS no permite conectar la pantalla.")}
final class Frames:NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
    let ci=CIContext(options:[.cacheIntermediates:false])
    let colors=CGColorSpace(name:CGColorSpace.sRGB)!
    var last=0.0
    func captureOutput(_ output:AVCaptureOutput,didOutput sampleBuffer:CMSampleBuffer,from connection:AVCaptureConnection) {
        let now=ProcessInfo.processInfo.systemUptime
        guard now-last>=0.065, let buffer = CMSampleBufferGetImageBuffer(sampleBuffer) else{return}
        last=now
        autoreleasepool {
            let frame=CIImage(cvPixelBuffer:buffer)
            let scale=min(1,1440/max(frame.extent.width,frame.extent.height))
            guard let jpeg=ci.jpegRepresentation(of:frame.transformed(by:.init(scaleX:scale,y:scale)),colorSpace:colors,options:[kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption:0.80]) else{return}
            var length=UInt32(jpeg.count).bigEndian
            do {
                try FileHandle.standardOutput.write(contentsOf:Data(bytes:&length,count:4))
                try FileHandle.standardOutput.write(contentsOf:jpeg)
            } catch {exit(0)}
        }
    }
}
let session=AVCaptureSession()
let frames=Frames()
let out=AVCaptureVideoDataOutput()
var target:AVCaptureDevice?
let deadline=Date().addingTimeInterval(14)
repeat {
    let devices=AVCaptureDevice.DiscoverySession(deviceTypes:[.external],mediaType:.muxed,position:.unspecified).devices
    target=devices.first{normalized($0.uniqueID)==id && $0.hasMediaType(.muxed)}
    if target != nil {break}
    RunLoop.current.run(until:Date().addingTimeInterval(0.35))
} while Date()<deadline
guard let device=target else{fail("No se encontró la pantalla USB del Duo. Desbloquéalo, acepta la confianza y cierra QuickTime si está usando la pantalla.")}
do {
    let input=try AVCaptureDeviceInput(device:device)
    guard session.canAddInput(input) else{fail("La pantalla del Duo está ocupada.")}
    session.addInput(input)
} catch{fail("No se pudo abrir la pantalla del Duo. Comprueba los permisos del Terminal.")}
out.alwaysDiscardsLateVideoFrames=true
out.videoSettings=[kCVPixelBufferPixelFormatTypeKey as String:kCVPixelFormatType_32BGRA]
out.setSampleBufferDelegate(frames,queue:DispatchQueue(label:"studio.ainimation.duo"))
guard session.canAddOutput(out) else{fail("No se pudo recibir el vídeo del Duo.")}
session.addOutput(out)
session.startRunning()
guard session.isRunning else{fail("No ha comenzado la sesión USB.")}
while session.isRunning && device.isConnected {RunLoop.current.run(until:Date().addingTimeInterval(0.5))}
session.stopRunning()
