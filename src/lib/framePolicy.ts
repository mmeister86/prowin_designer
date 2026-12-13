import { frameSrcDoc as applyFramePolicy } from '../../shared/prowin/framePolicy'

/** Apply the policy before any supplied markup, including complete HTML documents. */
export function frameSrcDoc(html: string, origin: string = location.origin): string {
  return applyFramePolicy(html, origin)
}
