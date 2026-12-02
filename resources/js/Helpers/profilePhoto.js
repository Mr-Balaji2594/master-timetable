export function profilePhotoUrl(photoPath) {
    if (!photoPath) return null;
    const filename = String(photoPath).replace(/^profiles\//, "");
    return `/profile-photo/${filename}`;
}
