import "server-only";
import QRCode from "qrcode";
import { appUrl } from "@/lib/email";

export function kioskUrl(token: string) {
  return `${appUrl()}/k/${token}`;
}

export function stationUrl(token: string) {
  return `${appUrl()}/s/${token}`;
}

export async function qrSvg(url: string) {
  return QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#142E26", light: "#FFFFFF" } });
}
