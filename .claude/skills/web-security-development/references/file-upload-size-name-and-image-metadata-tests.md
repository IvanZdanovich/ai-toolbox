# File upload size, name, and image metadata tests

UPLOAD_ONE_BYTE_OVER_CAP_GETS_413 — Cap the body in the proxy or in a wrapper that counts bytes, before the framework reads the form.
Wrong: cap only in the handler. FastAPI 0.170 took in all 196 MB first; a cap in front stopped at 1 MB.
Check: a test sends one byte too many, also without a `Content-Length` header.

UPLOAD_STORED_UNDER_GENERATED_NAME — Store it as a random id, and keep the client's name only as text in the database.
Wrong: store it by its base name. Two users sent `photo.jpg`, and one got the other's file. `a/..` became `..`, and `..\..\x.txt` stayed whole.
Check: two uploads with one name stay two files, and a name with `../` changes no path.

IMAGE_REENCODED_WITHOUT_GPS_BEFORE_OTHERS_FETCH — Phone photos carry the GPS position; Sharp 0.35 drops it by default.
Wrong: call `withMetadata()`, `keepMetadata()`, or `keepExif()`. The position stays in the file.
Check: a test uploads a photo with a GPS tag and finds none in the stored file.
Why: Sharp's prebuilt binary cannot decode HEIC, so convert HEIC elsewhere or refuse it.

IMAGE_TURNED_UPRIGHT_BEFORE_METADATA_IS_DROPPED — Call `.autoOrient()` in Sharp 0.35 before the output step.
Wrong: only re-encode. The rotation tag goes with the rest, so a portrait photo was stored as 40x20 and shows sideways.
Check: a photo with orientation 6 keeps its upright size after the upload.

UPLOAD_SERVED_ONLY_AFTER_NO_THREATS_FOUND — Refuse the file while the scan is pending or failed.
Wrong: serve any other result. `UNSUPPORTED`, `ACCESS_DENIED`, and `FAILED` files were never checked.
Check: a test finds an upload refused to other users until its scan result is clean.
Why: GuardDuty for S3 sets the `GuardDutyMalwareScanStatus` tag only if tagging was on before the upload. This was read from the AWS documentation, not tested.
