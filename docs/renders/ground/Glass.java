package com.minecart.display.render.engine;

import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Files;

/** Transparent sea glass. Each texel is a model pixel, as on the board. */
final class Glass {
    static final int SIZE=672;
    static final int[] COLOURS={0x518EB4,0x6BA3C6,0x84BBD4,0x9CCCE1,0xB4E0EB,0xD2F0F6,0xF3FFFE};

    BufferedImage make() throws IOException {
        var ink=new BufferedImage(SIZE,SIZE,BufferedImage.TYPE_INT_ARGB);
        byte[] data=Files.readAllBytes(Ground.WORK.resolve("cloud.bin"));
        if(data.length!=SIZE*SIZE)throw new IOException("Incomplete sea tile");
        for(int i=0;i<data.length;i++)ink.setRGB(i%SIZE,i/SIZE,0x30000000|COLOURS[data[i]]);
        return ink;
    }
}
