import { env } from '../env.ts'
import * as assets from '../assets.ts'

/* Image sourcing for the Resident and MCP agents. The frame CSP (TASK-27) only loads images
   from this instance, so every external image must become an asset first, and proWIN
   backgrounds and scenes come from Magnific via generate_image (DESIGN-prowin.md § 7). */

export const FRAME_IMAGE_RULE =
  'Frames only load images from this instance (its /a/ assets and /ir/ image requests). An external image URL (stock photo, logo, icon) is blocked: people see a broken image, and so does screenshot_frame. Copy every external image with upload_asset (source_url) first and embed the returned /a/ URL; never hotlink.'

export const IMAGE_SOURCING_GUIDE = `- Backgrounds and scenes: for proWIN, generate them with generate_image. The task you were given is the confirmation, so the image is generated right away (up to 4 per task). Every draft that needs a scene gets its OWN scene, matching its concept: never share one image across drafts, and never fall back to flat CSS fills to save images. One considered prompt each: scene, palette hexes, lighting, composition, and the empty region where the copy sits; no products, no text, no logos, no people as customers. Pick the aspect of the area the image fills: story (9:16) for a full-bleed 1080×1920 story background, portrait (2:3), landscape (3:2) or square for a band or tile. Embed the returned URL right away with object-fit: cover; screenshot_frame waits until the image is ready.
- Original brand material: the proWIN logo comes only from the original SVG links in DESIGN-prowin.md, copied with upload_asset. Never generate or redraw packshots, packaging or logos; when no approved packshot is available, leave a labelled product area.
- Stock photos (search_images), icons (search_icons) and logos (search_logos): pick the result, copy it with upload_asset, then embed the /a/ URL.`

export const SEARCH_IMAGES_DESCRIPTION =
  'Search free stock photography (Pexels) and get candidate photos WITH visual thumbnails: look at them and pick the one that fits the frame. Use concrete, scene-level queries ("team collaborating loft office", not "business"). For proWIN backgrounds and scenes prefer generate_image. Frames block external URLs: copy the chosen image_url with upload_asset (source_url) and embed the returned /a/ URL with object-fit: cover and a real alt text.'

export const SEARCH_IMAGES_RESULT_NOTE =
  'Copy the chosen image_url with upload_asset (source_url), then embed the returned /a/ URL (<img src> or CSS background, object-fit: cover). Frames block external image URLs. Pexels license: free to use and modify, no attribution required.'

export const SEARCH_ICONS_DESCRIPTION =
  'Search 200,000+ open-source UI icons as SVG URLs. Search the concept ("shopping cart", "arrow right"). Results are semantically named ids: pick by name. Frames block external URLs: copy the chosen svg_url with upload_asset (source_url) and embed the returned /a/ URL. For company logos use search_logos instead.'

export const ICON_USAGE_NOTE =
  'Copy the chosen svg_url with upload_asset (source_url) and embed the returned /a/ URL in <img src> or CSS; frames block external URLs. Monochrome icons render black by default: append ?color=%23<hex> (URL-encoded #) to recolor and &height=<px> to size before copying. For company/brand logos use search_logos instead.'

export const SEARCH_LOGOS_DESCRIPTION =
  'Find a company\'s logo by brand name or domain: returns the company\'s real mark as a URL (thumbnail included when possible), plus open-source vector marks for well-known brands. The exact domain ("acme.io") resolves far more reliably than a name. Frames block external URLs: copy the chosen logo with upload_asset (source_url) and embed the returned /a/ URL. Favicon-sourced logos are small rasters: display at 32px or less, never scale up. For the proWIN logo use the original SVG from DESIGN-prowin.md.'

export const LOGO_USAGE_NOTE =
  'Copy the chosen logo_url with upload_asset (source_url) and embed the returned /a/ URL; frames block external URLs. URLs from icons.duckduckgo.com are the company\'s favicon, a SMALL raster (16–48px): display at 32px or less and never scale up; if the design needs a large logo, prefer a vector mark below or ask your human for a logo file. URLs from cdn.brandfetch.io are high-res; size with CSS (height + width: auto). Vector marks are open-source SVG: "logos:" ids are full-color, "simple-icons:" ids are monochrome glyphs that take ?color=%23<hex>.'

export const GENERATE_IMAGE_DESCRIPTION =
  'Request an AI image (Magnific) and get a placeholder URL on this instance to embed. This does NOT generate anything yet: a human must confirm the request in the browser (it costs real money), and the placeholder URL then shows the image automatically. Embed the URL right away and never request the same image again. The default source for proWIN backgrounds and scenes: photographic, believable everyday settings (kitchen, bathroom, living room, desk at home, seasonal mood, calm technical stage) in warm natural light. No illustrations, watercolours or abstract art unless the request asks for them. Never for packshots, packaging, logos or seals. ONE considered prompt (subject, photographic style, composition, palette hexes, lighting, and where the calm empty area for the copy sits and how large it is). No personal or contact data in the prompt, no text in the image (text belongs in the HTML). `quality` is ignored (fixed quality).'

/** The built-in agent's generate_image (E-13): the task is the confirmation. MCP keeps GENERATE_IMAGE_DESCRIPTION. */
export const RESIDENT_GENERATE_IMAGE_DESCRIPTION =
  'Generate an AI image (Magnific) for the person who gave you this task and get its URL on this instance to embed. It starts right away; the URL shows a placeholder until the image is ready (usually under a minute), and screenshot_frame waits for it. Up to 4 images per task, so give each draft that needs a scene its own image, and never request the same image twice. The default source for proWIN backgrounds and scenes: photographic, believable everyday settings (kitchen, bathroom, living room, desk at home, seasonal mood, calm technical stage) in warm natural light. No illustrations, watercolours or abstract art unless the request asks for them. Never for packshots, packaging, logos or seals. ONE considered prompt (subject, photographic style, composition, palette hexes, lighting, and where the calm empty area for the copy sits and how large it is). No personal or contact data in the prompt, no text in the image (text belongs in the HTML). `quality` is ignored (fixed quality). If the daily limit is reached, the request waits for a human in the image requests panel.'

export const UPLOAD_ASSET_DESCRIPTION =
  'Copy an external image (png/jpg/webp/gif/svg, max 5 MB) into a permanent asset on this instance and get its /a/ URL. Frames block every external image URL, so use this for each stock photo, icon or logo before embedding it.'

export const MAX_UPLOADS_PER_RUN = 12

export type AgentUploadResult = { ok: true; payload: Record<string, unknown> } | { ok: false; message: string }

/** Fetch a public image (SSRF-guarded by fetchRemote) and store it as a canvas asset. */
export async function uploadImageForAgent(input: {
  canvasId: string
  ownerId?: string
  uploadedBy: string
  sourceUrl: unknown
}): Promise<AgentUploadResult> {
  const sourceUrl = typeof input.sourceUrl === 'string' ? input.sourceUrl.trim() : ''
  if (!sourceUrl) return { ok: false, message: 'source_url must be a public http(s) image URL' }
  try {
    const buf = await assets.fetchRemote(sourceUrl)
    const asset = await assets.createAsset(buf, {
      canvasId: input.canvasId,
      ...(input.ownerId ? { ownerId: input.ownerId } : {}),
      uploadedBy: input.uploadedBy,
    })
    const url = `${env.BETTER_AUTH_URL}/a/${asset.id}.${asset.ext}`
    return {
      ok: true,
      payload: {
        ok: true,
        url,
        mime: asset.mime,
        size_bytes: asset.size,
        usage: `<img src="${url}" alt="">`,
      },
    }
  } catch (e) {
    return { ok: false, message: `upload failed: ${e instanceof Error ? e.message : 'unknown error'}` }
  }
}
