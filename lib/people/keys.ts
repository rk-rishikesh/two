/** Where the pictures of somebody made in the app are kept. */
export const pictureKey = (slug: string, face: number, kind: 'avatar' | 'portrait') => `generated/person-${slug}-${face}-${kind}.webp`
