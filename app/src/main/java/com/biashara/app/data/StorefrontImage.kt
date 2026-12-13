package com.biashara.app.data

import java.io.InputStream
import java.io.OutputStream
import java.util.UUID

private const val MAX_BYTES = 2_500_000

internal class StorefrontImage(type: String, private val bytes: ByteArray, private val size: Int) {
    val boundary = UUID.randomUUID().toString()
    private val header = ("--$boundary\r\nContent-Disposition: form-data; name=\"image\"; filename=\"photo\"\r\n" +
        "Content-Type: $type\r\n\r\n").toByteArray()
    private val footer = "\r\n--$boundary--\r\n".toByteArray()
    val length = header.size + size + footer.size

    fun writeTo(stream: OutputStream) {
        stream.write(header)
        stream.write(bytes, 0, size)
        stream.write(footer)
    }
}

internal fun readStorefrontImage(type: String?, stream: InputStream): StorefrontImage {
    require(type == "image/jpeg" || type == "image/png" || type == "image/webp") {
        "Choose a JPEG, PNG or WebP image."
    }
    val bytes = ByteArray(MAX_BYTES + 1)
    var size = 0
    while (size < bytes.size) {
        val count = stream.read(bytes, size, bytes.size - size)
        if (count <= 0) break
        size += count
    }
    require(size in 1..MAX_BYTES) { "Choose a non-empty photo under 2.5 MB." }
    return StorefrontImage(type, bytes, size)
}
