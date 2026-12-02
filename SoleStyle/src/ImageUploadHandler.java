import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.UUID;

public class ImageUploadHandler implements HttpHandler {

    private static final int MAX_SIZE = 5 * 1024 * 1024;

    @Override
    public void handle(HttpExchange exchange) throws IOException {

        if (!"POST".equals(exchange.getRequestMethod())) {
            send(exchange, 405, "POST method required");
            return;
        }

        // Check admin session
        String cookieHeader =
            exchange.getRequestHeaders().getFirst("Cookie");

        boolean loggedIn = false;

        if (cookieHeader != null) {
            for (String cookie : cookieHeader.split(";")) {
                String[] parts = cookie.trim().split("=", 2);

                if (parts.length == 2 &&
                    parts[0].equals("SOLESTYLE_SESSION") &&
                    Main.isValidSession(parts[1])) {
                    loggedIn = true;
                    break;
                }
            }
        }

        if (!loggedIn) {
            send(exchange, 401, "Please login first");
            return;
        }

        String contentType =
            exchange.getRequestHeaders().getFirst("Content-Type");

        if (contentType == null ||
            !contentType.toLowerCase().startsWith("multipart/form-data;")) {
            send(exchange, 400, "Invalid upload format");
            return;
        }

        try {
            ByteArrayOutputStream buffer =
                new ByteArrayOutputStream();

            InputStream input = exchange.getRequestBody();
            byte[] chunk = new byte[4096];
            int count;

            while ((count = input.read(chunk)) != -1) {
                if (buffer.size() + count > MAX_SIZE + 65536) {
                    send(exchange, 413, "File is too large. Maximum 5 MB.");
                    return;
                }

                buffer.write(chunk, 0, count);
            }

            byte[] body = buffer.toByteArray();

            // Extract multipart boundary
            String boundary = null;

            for (String part : contentType.split(";")) {
                part = part.trim();

                if (part.startsWith("boundary=")) {
                    boundary = part.substring(9).trim();
                    if (boundary.startsWith("\"") &&
                        boundary.endsWith("\"")) {
                        boundary = boundary.substring(
                            1, boundary.length() - 1);
                    }
                }
            }

            if (boundary == null || boundary.isEmpty()) {
                send(exchange, 400, "Upload boundary missing");
                return;
            }

            String bodyText =
                new String(body, "ISO-8859-1");

            String marker = "name=\"imageFile\"";

            int fieldPosition = bodyText.indexOf(marker);

            if (fieldPosition < 0) {
                send(exchange, 400, "Please select an image");
                return;
            }

            int headerEnd = bodyText.indexOf("\r\n\r\n", fieldPosition);

            if (headerEnd < 0) {
                send(exchange, 400, "Invalid image data");
                return;
            }

            int dispositionStart = bodyText.lastIndexOf(
    "Content-Disposition:", fieldPosition
);

if (dispositionStart < 0) {
    send(exchange, 400, "Invalid image data");
    return;
}

String headers =
    bodyText.substring(dispositionStart, headerEnd);

            String filename = null;

            for (String line : headers.split("\r\n")) {
                if (line.toLowerCase().startsWith(
                    "content-disposition:")) {

                    for (String item : line.split(";")) {
                        item = item.trim();

                        if (item.startsWith("filename=\"")) {
                            filename = item.substring(10);
                            if (filename.endsWith("\"")) {
                                filename = filename.substring(
                                    0, filename.length() - 1);
                            }
                        }
                    }
                }
            }

            if (filename == null || filename.trim().isEmpty()) {
                send(exchange, 400, "Please select an image");
                return;
            }

            String extension = "";

            int dot = filename.lastIndexOf(".");

            if (dot >= 0) {
                extension = filename.substring(dot).toLowerCase();
            }

            if (!extension.equals(".jpg") &&
                !extension.equals(".jpeg") &&
                !extension.equals(".png") &&
                !extension.equals(".webp")) {
                send(exchange, 400, "Only JPG, PNG and WEBP are allowed");
                return;
            }

            String mime = "";

            for (String line : headers.split("\r\n")) {
                if (line.toLowerCase().startsWith("content-type:")) {
                    mime = line.substring(
                        line.indexOf(":") + 1).trim().toLowerCase();
                }
            }

            if (!mime.equals("image/jpeg") &&
                !mime.equals("image/png") &&
                !mime.equals("image/webp")) {
                send(exchange, 400, "Invalid image type");
                return;
            }

            int dataStart = headerEnd + 4;

            String endMarker = "\r\n--" + boundary;

            int dataEnd = bodyText.indexOf(endMarker, dataStart);

            if (dataEnd < 0) {
                send(exchange, 400, "Invalid image data");
                return;
            }

            int fileSize = dataEnd - dataStart;

            if (fileSize <= 0 || fileSize > MAX_SIZE) {
                send(exchange, 413, "File must be between 1 byte and 5 MB");
                return;
            }

            byte[] imageBytes = new byte[fileSize];

            System.arraycopy(
                body, dataStart, imageBytes, 0, fileSize);

            // Check actual image file signature
            if (!isValidImage(imageBytes, extension)) {
                send(exchange, 400, "Image file is invalid");
                return;
            }

            String safeName =
                UUID.randomUUID().toString() + extension;

            Path imageFolder = Paths.get("public", "images")
                .toAbsolutePath().normalize();

            Files.createDirectories(imageFolder);

            Path destination =
                imageFolder.resolve(safeName).normalize();

            if (!destination.startsWith(imageFolder)) {
                send(exchange, 400, "Invalid filename");
                return;
            }

            Files.write(destination, imageBytes);

            send(exchange, 200,
                "{\"success\":true,\"image\":\"" +
                safeName + "\",\"message\":\"Image uploaded successfully\"}");

        } catch (Exception e) {
            e.printStackTrace();
            send(exchange, 500, "Unable to upload image");
        }
    }

    private static boolean isValidImage(
        byte[] data, String extension) {

        if (extension.equals(".jpg") || extension.equals(".jpeg")) {
            return data.length >= 3 &&
                (data[0] & 255) == 255 &&
                (data[1] & 255) == 216 &&
                (data[2] & 255) == 255;
        }

        if (extension.equals(".png")) {
            return data.length >= 8 &&
                (data[0] & 255) == 137 &&
                data[1] == 80 && data[2] == 78 &&
                data[3] == 71 && data[4] == 13 &&
                data[5] == 10 && data[6] == 26 &&
                data[7] == 10;
        }

        if (extension.equals(".webp")) {
            return data.length >= 12 &&
                new String(data, 0, 4).equals("RIFF") &&
                new String(data, 8, 4).equals("WEBP");
        }

        return false;
    }

    private static void send(
        HttpExchange exchange, int status, String message)
        throws IOException {

        byte[] response = message.getBytes("UTF-8");

        exchange.getResponseHeaders().set(
            "Content-Type", "application/json; charset=UTF-8");

        exchange.sendResponseHeaders(status, response.length);

        try (OutputStream output = exchange.getResponseBody()) {
            output.write(response);
        }
    }
}
