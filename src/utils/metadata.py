def inspect_metadata(image):
    # EXIF presence/absence is not proof of authenticity.
    try:
        exif = image.getexif()
        return {"exif_present": bool(exif), "exif_field_count": len(exif)}
    except Exception:
        return {"exif_present": False, "exif_field_count": 0}
