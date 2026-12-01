/**
 * The image-model registry. `provider` names the credential family that can
 * run it — imageGen runs it on the server credentials.
 */
export type ImageProvider = 'magnific'

export interface ImageModelOption {
  id: string
  name: string
  blurb: string
  provider: ImageProvider
}

export const IMAGE_MODELS: ImageModelOption[] = [
  {
    id: 'magnific-one',
    name: 'Magnific One',
    blurb: 'Das zentrale Bildmodell dieses Servers für Motive und Hintergründe.',
    provider: 'magnific',
  },
]
