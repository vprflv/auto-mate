type TextFile = { name: string; text: string };

const crcTable = Uint32Array.from({ length: 256 }, (_, byte) => {
    let crc = byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    return crc;
});

function crc32(bytes: Uint8Array): number {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
    return (crc ^ 0xffffffff) >>> 0;
}

/** Small, uncompressed ZIP for independent UTF-8 import templates. */
export function createPartsTemplateArchive(files: TextFile[]): Blob {
    if (files.length > 0xffff) throw new Error('В одном архиве слишком много файлов.');
    const encoder = new TextEncoder();
    const entries: BlobPart[] = [];
    const directory: BlobPart[] = [];
    let offset = 0;
    let directorySize = 0;
    for (const file of files) {
        const name = encoder.encode(file.name);
        const contents = encoder.encode(file.text);
        const crc = crc32(contents);
        const local = new DataView(new ArrayBuffer(30));
        local.setUint32(0, 0x04034b50, true);
        local.setUint16(4, 20, true);
        local.setUint16(6, 0x0800, true); // UTF-8 filename.
        local.setUint16(12, 33, true); // 1980-01-01, the earliest ZIP date.
        local.setUint32(14, crc, true);
        local.setUint32(18, contents.length, true);
        local.setUint32(22, contents.length, true);
        local.setUint16(26, name.length, true);
        entries.push(local.buffer, name, contents);

        const central = new DataView(new ArrayBuffer(46));
        central.setUint32(0, 0x02014b50, true);
        central.setUint16(4, 20, true);
        central.setUint16(6, 20, true);
        central.setUint16(8, 0x0800, true);
        central.setUint16(14, 33, true);
        central.setUint32(16, crc, true);
        central.setUint32(20, contents.length, true);
        central.setUint32(24, contents.length, true);
        central.setUint16(28, name.length, true);
        central.setUint32(42, offset, true);
        directory.push(central.buffer, name);
        offset += local.byteLength + name.length + contents.length;
        directorySize += central.byteLength + name.length;
        if (offset + directorySize > 0xffffffff) throw new Error('Архив слишком большой.');
    }

    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, directorySize, true);
    end.setUint32(16, offset, true);
    return new Blob([...entries, ...directory, end.buffer], { type: 'application/zip' });
}
