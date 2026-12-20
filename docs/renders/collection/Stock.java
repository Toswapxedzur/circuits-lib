import com.google.gson.*;
import java.nio.file.*;
import javax.imageio.ImageIO;
import java.util.*;

/** Read original sprite values in drawing order so printed copper can be preserved independently. */
class Stock {
    static final Path RES = Path.of("display/src/main/resources");
    static final Map<String,String[][]> cache = new HashMap<>();

    static String[][] rows(String id, String face) throws Exception {
        String key = id + face;
        if (!cache.containsKey(key)) {
            var im = ImageIO.read(RES.resolve("textures/parts/" + id + ".png").toFile());
            int w = im.getWidth(), h = im.getHeight();
            boolean end = face.equals("east") || face.equals("west");
            boolean flip = Set.of("up","south","north").contains(face);
            var out = new String[end ? w : h][end ? h : w];
            for (int y=0; y<h; y++) for (int x=0; x<w; x++) {
                int pixel = Integer.rotateLeft(im.getRGB(x,y), 8);
                out[end ? w-1-x : flip ? h-1-y : y][end ? h-1-y : x] = String.format("%08X", pixel);
            }
            cache.put(key, out);
        }
        return cache.get(key);
    }

    public static void main(String[] args) throws Exception {
        var stock = new TreeMap<String,Object>();
        try (var files = Files.newDirectoryStream(RES.resolve("models/parts"),"*.json")) {
            for (Path path : files) {
                var m = JsonParser.parseString(Files.readString(path)).getAsJsonObject();
                var elements = new TreeMap<Integer,Map<String,String[][]>>();
                int i=0;
                for (var box : m.getAsJsonArray("elements")) {
                    var faces = new TreeMap<String,String[][]>();
                    for (var f : box.getAsJsonObject().getAsJsonObject("faces").entrySet())
                        faces.put(f.getKey(), rows(f.getValue().getAsString(), f.getKey()));
                    elements.put(i++, faces);
                }
                i=0;
                for (var q : m.getAsJsonArray("quads"))
                    elements.get(i++).put("quad",rows(q.getAsJsonObject().get("sprite").getAsString(),"quad"));
                stock.put(m.get("id").getAsString(), elements);
            }
        }
        Files.writeString(Path.of("display/build/collection/stock.json"),new Gson().toJson(stock));
    }
}
