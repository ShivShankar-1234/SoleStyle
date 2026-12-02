import com.sun.net.httpserver.HttpServer;
import com.sun.net.httpserver.HttpExchange;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.UUID;
import java.io.ByteArrayOutputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.io.OutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.io.InputStream;

public class Main {
    private static final Map<String, String> adminSessions =
    new ConcurrentHashMap<String, String>();

    private static final Map<String, Customer> customerSessions =
    new ConcurrentHashMap<String, Customer>();

    public static boolean isValidSession(String sessionId) {
    return sessionId != null && adminSessions.containsKey(sessionId);
}

    public static void main(String[] args) throws IOException {

        int port = 8080;
        String envPort = System.getenv("PORT");
        if (envPort != null && !envPort.trim().isEmpty()) {
            try {
                port = Integer.parseInt(envPort.trim());
            } catch (NumberFormatException ignored) {}
        }

        HttpServer server = HttpServer.create(
            new InetSocketAddress(port), 0
        );

        // API: Display and search products
        server.createContext("/api/products", exchange -> {

            try {
                String query = exchange.getRequestURI().getRawQuery();
                String brand = null;

                if (query != null) {
                    for (String param : query.split("&")) {
                        String[] parts = param.split("=", 2);

                        if (parts.length == 2 &&
                            parts[0].equals("brand")) {
                            brand = URLDecoder.decode(
                                parts[1], "UTF-8"
                            );
                        }
                    }
                }

                ProductDAO dao = new ProductDAO();

                ArrayList<Product> products;

                if (brand != null && !brand.trim().isEmpty()) {
                    products = dao.searchByBrand(brand.trim());
                } else {
                    products = dao.getAllProducts();
                }

                StringBuilder json = new StringBuilder("[");
                
                for (int i = 0; i < products.size(); i++) {

                    Product p = products.get(i);

                    if (i > 0) {
                        json.append(",");
                    }

                    json.append("{")
                        .append("\"productId\":").append(p.getProductId()).append(",")
                        .append("\"productName\":\"").append(escape(p.getProductName())).append("\",")
                        .append("\"brandName\":\"").append(escape(p.getBrandName())).append("\",")
                        .append("\"categoryName\":\"").append(escape(p.getCategoryName())).append("\",")
                        .append("\"description\":\"").append(escape(p.getDescription())).append("\",")
                        .append("\"price\":").append(p.getPrice()).append(",")
                        .append("\"image\":\"").append(escape(p.getImage())).append("\",")
                        .append("\"stock\":").append(p.getStock())
                        .append("}");
                }

                json.append("]");

                sendResponse(exchange, 200, json.toString(),
                    "application/json; charset=UTF-8");

            } catch (Exception e) {
                e.printStackTrace();

                sendResponse(exchange, 500,
                    "{\"error\":\"Unable to fetch products\"}",
                    "application/json; charset=UTF-8");
            }
        });

        // Admin Login API
server.createContext("/api/admin/login", exchange -> {

    try {
        if (!exchange.getRequestMethod().equals("POST")) {
            sendResponse(exchange, 405,
                "{\"success\":false,\"message\":\"POST method required\"}",
                "application/json; charset=UTF-8");
            return;
        }

        InputStream input = exchange.getRequestBody();

ByteArrayOutputStream buffer = new ByteArrayOutputStream();

byte[] chunk = new byte[4096];
int bytesRead;

while ((bytesRead = input.read(chunk)) != -1) {
    buffer.write(chunk, 0, bytesRead);
}

byte[] body = buffer.toByteArray();

        String formData = new String(
            body, StandardCharsets.UTF_8
        );

        String username = "";
        String password = "";

        for (String param : formData.split("&")) {

            String[] parts = param.split("=", 2);

            if (parts.length == 2) {

                String key = URLDecoder.decode(parts[0], "UTF-8");
                String value = URLDecoder.decode(parts[1], "UTF-8");

                if (key.equals("username")) {
                    username = value;
                }

                if (key.equals("password")) {
                    password = value;
                }
            }
        }

        AdminDAO dao = new AdminDAO();

        if (dao.loginAdmin(username, password)) {

    String sessionId = UUID.randomUUID().toString();

    adminSessions.put(sessionId, username);

    exchange.getResponseHeaders().add(
        "Set-Cookie",
        "SOLESTYLE_SESSION=" + sessionId +
        "; Path=/; HttpOnly; SameSite=Lax; Max-Age=1800"
    );

    sendResponse(exchange, 200,
        "{\"success\":true,\"message\":\"Login successful\"}",
        "application/json; charset=UTF-8");

} else {

            sendResponse(exchange, 401,
                "{\"success\":false,\"message\":\"Invalid username or password\"}",
                "application/json; charset=UTF-8");
        }

    } catch (Exception e) {

        e.printStackTrace();

        sendResponse(exchange, 500,
            "{\"success\":false,\"message\":\"Server error\"}",
            "application/json; charset=UTF-8");
    }
});

// Admin Logout API
server.createContext("/api/admin/logout", exchange -> {

    if (!exchange.getRequestMethod().equals("POST")) {
        sendResponse(exchange, 405,
            "{\"success\":false,\"message\":\"POST method required\"}",
            "application/json; charset=UTF-8");
        return;
    }

    String sessionId = null;

    String cookieHeader =
        exchange.getRequestHeaders().getFirst("Cookie");

    if (cookieHeader != null) {
        for (String cookie : cookieHeader.split(";")) {

            String[] parts = cookie.trim().split("=", 2);

            if (parts.length == 2 &&
                parts[0].equals("SOLESTYLE_SESSION")) {

                sessionId = parts[1];
                break;
            }
        }
    }

    if (sessionId != null) {
        adminSessions.remove(sessionId);
    }

    exchange.getResponseHeaders().add(
        "Set-Cookie",
        "SOLESTYLE_SESSION=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"
    );

    sendResponse(exchange, 200,
        "{\"success\":true,\"message\":\"Logout successful\"}",
        "application/json; charset=UTF-8");
});

// Admin Change Username API
server.createContext("/api/admin/change-username", exchange -> {

    if (!exchange.getRequestMethod().equals("POST")) {
        sendResponse(exchange, 405,
            "{\"success\":false,\"message\":\"POST method required\"}",
            "application/json; charset=UTF-8");
        return;
    }

    String sessionId = null;

    String cookieHeader =
        exchange.getRequestHeaders().getFirst("Cookie");

    if (cookieHeader != null) {
        for (String cookie : cookieHeader.split(";")) {
            String[] parts = cookie.trim().split("=", 2);

            if (parts.length == 2 &&
                parts[0].equals("SOLESTYLE_SESSION")) {
                sessionId = parts[1];
                break;
            }
        }
    }

    String currentUsername =
        sessionId == null ? null : adminSessions.get(sessionId);

    if (currentUsername == null) {
        sendResponse(exchange, 401,
            "{\"success\":false,\"message\":\"Please login first\"}",
            "application/json; charset=UTF-8");
        return;
    }

    try {
        InputStream input = exchange.getRequestBody();

ByteArrayOutputStream buffer = new ByteArrayOutputStream();

byte[] chunk = new byte[4096];
int bytesRead;

while ((bytesRead = input.read(chunk)) != -1) {
    buffer.write(chunk, 0, bytesRead);
}

String formData = new String(
    buffer.toByteArray(),
    StandardCharsets.UTF_8
);

        String currentPassword = "";
        String newUsername = "";

        for (String param : formData.split("&")) {
            String[] parts = param.split("=", 2);

            if (parts.length == 2) {
                String key = URLDecoder.decode(parts[0], "UTF-8");
                String value = URLDecoder.decode(parts[1], "UTF-8");

                if (key.equals("currentPassword")) currentPassword = value;
                if (key.equals("newUsername")) newUsername = value;
            }
        }

        AdminDAO dao = new AdminDAO();

        if (dao.changeUsername(
                currentUsername, currentPassword, newUsername)) {

            adminSessions.clear();

            exchange.getResponseHeaders().add(
                "Set-Cookie",
                "SOLESTYLE_SESSION=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"
            );

            sendResponse(exchange, 200,
                "{\"success\":true,\"message\":\"Username changed. Please login again.\"}",
                "application/json; charset=UTF-8");

        } else {
            sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Invalid password, username or username already exists\"}",
                "application/json; charset=UTF-8");
        }

    } catch (Exception e) {
        e.printStackTrace();

        sendResponse(exchange, 500,
            "{\"success\":false,\"message\":\"Username change failed\"}",
            "application/json; charset=UTF-8");
    }
});

        // Check Admin Session
server.createContext("/api/admin/check", exchange -> {

    String sessionId = null;

    String cookieHeader =
        exchange.getRequestHeaders().getFirst("Cookie");

    if (cookieHeader != null) {

        for (String cookie : cookieHeader.split(";")) {

            String[] parts = cookie.trim().split("=", 2);

            if (parts.length == 2 &&
                parts[0].equals("SOLESTYLE_SESSION")) {

                sessionId = parts[1];
                break;
            }
        }
    }

    String username = null;

    if (sessionId != null) {
        username = adminSessions.get(sessionId);
    }

    if (username != null) {

        sendResponse(exchange, 200,
            "{\"success\":true,\"username\":\"" +
            escape(username) + "\"}",
            "application/json; charset=UTF-8");

    } else {

        sendResponse(exchange, 401,
            "{\"success\":false,\"message\":\"Please login first\"}",
            "application/json; charset=UTF-8");
    }
});

// Admin Change Password API
server.createContext("/api/admin/change-password", exchange -> {

    if (!exchange.getRequestMethod().equals("POST")) {
        sendResponse(exchange, 405,
            "{\"success\":false,\"message\":\"POST method required\"}",
            "application/json; charset=UTF-8");
        return;
    }

    String sessionId = null;

    String cookieHeader =
        exchange.getRequestHeaders().getFirst("Cookie");

    if (cookieHeader != null) {
        for (String cookie : cookieHeader.split(";")) {

            String[] parts = cookie.trim().split("=", 2);

            if (parts.length == 2 &&
                parts[0].equals("SOLESTYLE_SESSION")) {
                sessionId = parts[1];
                break;
            }
        }
    }

    String username =
        sessionId == null ? null : adminSessions.get(sessionId);

    if (username == null) {
        sendResponse(exchange, 401,
            "{\"success\":false,\"message\":\"Please login first\"}",
            "application/json; charset=UTF-8");
        return;
    }

    try {
        InputStream input = exchange.getRequestBody();
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();

        byte[] chunk = new byte[4096];
        int bytesRead;

        while ((bytesRead = input.read(chunk)) != -1) {
            buffer.write(chunk, 0, bytesRead);
        }

        String formData = new String(
            buffer.toByteArray(), StandardCharsets.UTF_8
        );

        String currentPassword = "";
        String newPassword = "";

        for (String param : formData.split("&")) {
            String[] parts = param.split("=", 2);

            if (parts.length == 2) {
                String key = URLDecoder.decode(parts[0], "UTF-8");
                String value = URLDecoder.decode(parts[1], "UTF-8");

                if (key.equals("currentPassword")) {
                    currentPassword = value;
                }

                if (key.equals("newPassword")) {
                    newPassword = value;
                }
            }
        }

        AdminDAO dao = new AdminDAO();

        if (dao.changePassword(username, currentPassword, newPassword)) {

            adminSessions.clear();

            exchange.getResponseHeaders().add(
                "Set-Cookie",
                "SOLESTYLE_SESSION=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"
            );

            sendResponse(exchange, 200,
                "{\"success\":true,\"message\":\"Password changed. Please login again.\"}",
                "application/json; charset=UTF-8");

        } else {
            sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Current password is incorrect or new password is invalid\"}",
                "application/json; charset=UTF-8");
        }

    } catch (Exception e) {
        e.printStackTrace();

        sendResponse(exchange, 500,
            "{\"success\":false,\"message\":\"Password change failed\"}",
            "application/json; charset=UTF-8");
    }
});

        // Admin Dashboard API
server.createContext("/api/admin/dashboard", exchange -> {

    String sessionId = null;

    String cookieHeader =
        exchange.getRequestHeaders().getFirst("Cookie");

    if (cookieHeader != null) {
        for (String cookie : cookieHeader.split(";")) {

            String[] parts = cookie.trim().split("=", 2);

            if (parts.length == 2 &&
                parts[0].equals("SOLESTYLE_SESSION")) {

                sessionId = parts[1];
                break;
            }
        }
    }

    String username = null;

    if (sessionId != null) {
        username = adminSessions.get(sessionId);
    }

    if (username == null) {
        sendResponse(exchange, 401,
            "{\"success\":false,\"message\":\"Please login first\"}",
            "application/json; charset=UTF-8");
        return;
    }

    try {

        DashboardDAO dao = new DashboardDAO();

        int products = dao.getTotalProducts();
        int brands = dao.getTotalBrands();
        int categories = dao.getTotalCategories();
        int orders = dao.getTotalOrders();

        String json =
            "{\"success\":true," +
            "\"products\":" + products + "," +
            "\"brands\":" + brands + "," +
            "\"categories\":" + categories + "," +
            "\"orders\":" + orders + "," +
            "\"totalProducts\":" + products + "," +
            "\"totalBrands\":" + brands + "," +
            "\"totalCategories\":" + categories + "," +
            "\"totalOrders\":" + orders + "}";

        sendResponse(exchange, 200, json,
            "application/json; charset=UTF-8");

    } catch (Exception e) {

        e.printStackTrace();

        sendResponse(exchange, 500,
            "{\"success\":false,\"message\":\"Dashboard error\"}",
            "application/json; charset=UTF-8");
    }
});

        // Admin - Get All Brands
server.createContext("/api/admin/brands", exchange -> {

    String sessionId = null;

    String cookieHeader =
        exchange.getRequestHeaders().getFirst("Cookie");

    if (cookieHeader != null) {
        for (String cookie : cookieHeader.split(";")) {
            String[] parts = cookie.trim().split("=", 2);

            if (parts.length == 2 &&
                parts[0].equals("SOLESTYLE_SESSION")) {
                sessionId = parts[1];
                break;
            }
        }
    }

    String username = null;

    if (sessionId != null) {
        username = adminSessions.get(sessionId);
    }

    if (username == null) {
        sendResponse(exchange, 401,
            "{\"success\":false,\"message\":\"Please login first\"}",
            "application/json; charset=UTF-8");
        return;
    }

    try {
        BrandDAO dao = new BrandDAO();
        ArrayList<String[]> brands = dao.getAllBrandsWithId();

        StringBuilder json = new StringBuilder();
        json.append("{\"success\":true,\"brands\":[");

        for (int i = 0; i < brands.size(); i++) {
            if (i > 0) json.append(",");

            json.append("{");
            json.append("\"brandId\":").append(brands.get(i)[0]).append(",");
            json.append("\"brandName\":\"")
                .append(brands.get(i)[1].replace("\\", "\\\\").replace("\"", "\\\""))
                .append("\"}");
        }

        json.append("]}");

        sendResponse(exchange, 200, json.toString(),
            "application/json; charset=UTF-8");

    } catch (Exception e) {
        e.printStackTrace();

        sendResponse(exchange, 500,
            "{\"success\":false,\"message\":\"Brands error\"}",
            "application/json; charset=UTF-8");
    }
});

server.createContext("/api/admin/brands/add", exchange -> {

    if (!"POST".equals(exchange.getRequestMethod())) {
        sendResponse(exchange, 405,
            "{\"success\":false,\"message\":\"POST required\"}",
            "application/json; charset=UTF-8");
        return;
    }

    String cookie = exchange.getRequestHeaders().getFirst("Cookie");
    boolean loggedIn = false;

    if (cookie != null) {
        for (String item : cookie.split(";")) {
            String[] parts = item.trim().split("=", 2);

            if (parts.length == 2 &&
                parts[0].equals("SOLESTYLE_SESSION") &&
                isValidSession(parts[1])) {
                loggedIn = true;
                break;
            }
        }
    }

    if (!loggedIn) {
        sendResponse(exchange, 401,
            "{\"success\":false,\"message\":\"Please login first\"}",
            "application/json; charset=UTF-8");
        return;
    }

    try {
        InputStream input = exchange.getRequestBody();
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        byte[] chunk = new byte[4096];
        int count;

        while ((count = input.read(chunk)) != -1) {
            buffer.write(chunk, 0, count);
        }

        String form = new String(
            buffer.toByteArray(), StandardCharsets.UTF_8);

        String brandName = "";

        for (String param : form.split("&")) {
            String[] parts = param.split("=", 2);

            if (parts.length == 2 &&
                URLDecoder.decode(parts[0], "UTF-8").equals("brandName")) {
                brandName = URLDecoder.decode(parts[1], "UTF-8").trim();
            }
        }

        if (brandName.isEmpty()) {
            sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Brand name required\"}",
                "application/json; charset=UTF-8");
            return;
        }

        BrandDAO dao = new BrandDAO();
        boolean added = dao.addBrand(brandName);

        if (added) {
            sendResponse(exchange, 200,
                "{\"success\":true,\"message\":\"Brand added successfully\"}",
                "application/json; charset=UTF-8");
        } else {
            sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Unable to add brand. It may already exist.\"}",
                "application/json; charset=UTF-8");
        }

    } catch (Exception e) {
        e.printStackTrace();
        sendResponse(exchange, 500,
            "{\"success\":false,\"message\":\"Brand error\"}",
            "application/json; charset=UTF-8");
    }
});

server.createContext("/api/admin/brands/delete", exchange -> {

    if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
        exchange.sendResponseHeaders(405, -1);
        return;
    }

    String cookie = exchange.getRequestHeaders()
            .getFirst("Cookie");

    String sessionId = null;

    if (cookie != null) {
        for (String part : cookie.split(";")) {
            part = part.trim();

            if (part.startsWith("SOLESTYLE_SESSION=")) {
                sessionId = part.substring(
                        "SOLESTYLE_SESSION=".length()
                );
            }
        }
    }

    if (!isValidSession(sessionId)) {
        String response = "{\"success\":false,\"message\":\"Unauthorized\"}";
        byte[] bytes = response.getBytes("UTF-8");

        exchange.getResponseHeaders()
                .set("Content-Type", "application/json; charset=UTF-8");

        exchange.sendResponseHeaders(401, bytes.length);
        exchange.getResponseBody().write(bytes);
        exchange.close();
        return;
    }

    java.io.ByteArrayOutputStream bodyBytes =
        new java.io.ByteArrayOutputStream();

byte[] buffer = new byte[1024];
int bytesRead;

while ((bytesRead = exchange.getRequestBody().read(buffer)) != -1) {
    bodyBytes.write(buffer, 0, bytesRead);
}

String body = new String(bodyBytes.toByteArray(), "UTF-8");

    String brandIdValue = null;

    for (String pair : body.split("&")) {
        String[] parts = pair.split("=", 2);

        if (parts.length == 2 && parts[0].equals("brandId")) {
            brandIdValue = java.net.URLDecoder.decode(
                    parts[1], "UTF-8"
            );
        }
    }

    String response;

    try {
        int brandId = Integer.parseInt(brandIdValue);

        boolean deleted = new BrandDAO().deleteBrand(brandId);

        if (deleted) {
            response = "{\"success\":true,\"message\":\"Brand deleted successfully\"}";
        } else {
            response = "{\"success\":false,\"message\":\"Brand could not be deleted. It may be used by existing products.\"}";
        }

    } catch (Exception e) {
        response = "{\"success\":false,\"message\":\"Invalid brand ID\"}";
    }

    byte[] bytes = response.getBytes("UTF-8");

    exchange.getResponseHeaders()
            .set("Content-Type", "application/json; charset=UTF-8");

    exchange.sendResponseHeaders(200, bytes.length);
    exchange.getResponseBody().write(bytes);
    exchange.close();
});

        // Admin - Get All Categories
server.createContext("/api/admin/categories", exchange -> {

    String sessionId = null;

    String cookieHeader =
        exchange.getRequestHeaders().getFirst("Cookie");

    if (cookieHeader != null) {
        for (String cookie : cookieHeader.split(";")) {
            String[] parts = cookie.trim().split("=", 2);

            if (parts.length == 2 &&
                parts[0].equals("SOLESTYLE_SESSION")) {
                sessionId = parts[1];
                break;
            }
        }
    }

    String username = null;

    if (sessionId != null) {
        username = adminSessions.get(sessionId);
    }

    if (username == null) {
        sendResponse(exchange, 401,
            "{\"success\":false,\"message\":\"Please login first\"}",
            "application/json; charset=UTF-8");
        return;
    }

    try {
        CategoryDAO dao = new CategoryDAO();
        ArrayList<String[]> categories =
            dao.getAllCategoriesWithId();

        StringBuilder json = new StringBuilder();
        json.append("{\"success\":true,\"categories\":[");

        for (int i = 0; i < categories.size(); i++) {
            if (i > 0) json.append(",");

            json.append("{");
            json.append("\"categoryId\":")
                .append(categories.get(i)[0]).append(",");

            json.append("\"categoryName\":\"")
                .append(categories.get(i)[1]
                    .replace("\\", "\\\\")
                    .replace("\"", "\\\""))
                .append("\"}");
        }

        json.append("]}");

        sendResponse(exchange, 200, json.toString(),
            "application/json; charset=UTF-8");

    } catch (Exception e) {
        e.printStackTrace();

        sendResponse(exchange, 500,
            "{\"success\":false,\"message\":\"Categories error\"}",
            "application/json; charset=UTF-8");
    }
});

server.createContext("/api/admin/categories/add", exchange -> {

    if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
        exchange.sendResponseHeaders(405, -1);
        return;
    }

    String cookie = exchange.getRequestHeaders()
            .getFirst("Cookie");

    String sessionId = null;

    if (cookie != null) {
        for (String part : cookie.split(";")) {
            part = part.trim();

            if (part.startsWith("SOLESTYLE_SESSION=")) {
                sessionId = part.substring(
                        "SOLESTYLE_SESSION=".length()
                );
            }
        }
    }

    if (!isValidSession(sessionId)) {
        String response =
                "{\"success\":false,\"message\":\"Unauthorized\"}";

        byte[] bytes = response.getBytes("UTF-8");

        exchange.getResponseHeaders().set(
                "Content-Type",
                "application/json; charset=UTF-8"
        );

        exchange.sendResponseHeaders(401, bytes.length);
        exchange.getResponseBody().write(bytes);
        exchange.close();
        return;
    }

    java.io.ByteArrayOutputStream bodyBytes =
            new java.io.ByteArrayOutputStream();

    byte[] buffer = new byte[1024];
    int bytesRead;

    while ((bytesRead = exchange.getRequestBody().read(buffer)) != -1) {
        bodyBytes.write(buffer, 0, bytesRead);
    }

    String body = new String(
            bodyBytes.toByteArray(), "UTF-8"
    );

    String categoryName = null;

    for (String pair : body.split("&")) {
        String[] parts = pair.split("=", 2);

        if (parts.length == 2 && parts[0].equals("categoryName")) {
            categoryName = java.net.URLDecoder.decode(
                    parts[1], "UTF-8"
            );
        }
    }

    String response;

    if (categoryName == null || categoryName.trim().isEmpty()) {

        response = "{\"success\":false,\"message\":\"Category name is required\"}";

    } else {

        boolean added = new CategoryDAO().addCategory(
                categoryName.trim()
        );

        if (added) {
            response = "{\"success\":true,\"message\":\"Category added successfully\"}";
        } else {
            response = "{\"success\":false,\"message\":\"Unable to add category\"}";
        }
    }

    byte[] bytes = response.getBytes("UTF-8");

    exchange.getResponseHeaders().set(
            "Content-Type",
            "application/json; charset=UTF-8"
    );

    exchange.sendResponseHeaders(200, bytes.length);
    exchange.getResponseBody().write(bytes);
    exchange.close();
});

server.createContext("/api/admin/categories/delete", exchange -> {

    if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
        exchange.sendResponseHeaders(405, -1);
        return;
    }

    String cookie = exchange.getRequestHeaders()
            .getFirst("Cookie");

    String sessionId = null;

    if (cookie != null) {
        for (String part : cookie.split(";")) {
            part = part.trim();

            if (part.startsWith("SOLESTYLE_SESSION=")) {
                sessionId = part.substring(
                        "SOLESTYLE_SESSION=".length()
                );
            }
        }
    }

    if (!isValidSession(sessionId)) {
        String response =
                "{\"success\":false,\"message\":\"Unauthorized\"}";

        byte[] bytes = response.getBytes("UTF-8");

        exchange.getResponseHeaders().set(
                "Content-Type",
                "application/json; charset=UTF-8"
        );

        exchange.sendResponseHeaders(401, bytes.length);
        exchange.getResponseBody().write(bytes);
        exchange.close();
        return;
    }

    java.io.ByteArrayOutputStream bodyBytes =
            new java.io.ByteArrayOutputStream();

    byte[] buffer = new byte[1024];
    int bytesRead;

    try {
        while ((bytesRead =
                exchange.getRequestBody().read(buffer)) != -1) {

            bodyBytes.write(buffer, 0, bytesRead);
        }

        String body = new String(
                bodyBytes.toByteArray(), "UTF-8"
        );

        String categoryIdValue = null;

        for (String pair : body.split("&")) {
            String[] parts = pair.split("=", 2);

            if (parts.length == 2 &&
                    parts[0].equals("categoryId")) {

                categoryIdValue =
                        java.net.URLDecoder.decode(
                                parts[1], "UTF-8"
                        );
            }
        }

        String response;

        if (categoryIdValue == null ||
                categoryIdValue.trim().isEmpty()) {

            response =
                    "{\"success\":false,\"message\":\"Category ID is required\"}";

        } else {

            int categoryId = Integer.parseInt(categoryIdValue);

            boolean deleted =
                    new CategoryDAO().deleteCategory(categoryId);

            if (deleted) {
                response =
                        "{\"success\":true,\"message\":\"Category deleted successfully\"}";
            } else {
                response =
                        "{\"success\":false,\"message\":\"Category could not be deleted. It may contain products.\"}";
            }
        }

        byte[] bytes = response.getBytes("UTF-8");

        exchange.getResponseHeaders().set(
                "Content-Type",
                "application/json; charset=UTF-8"
        );

        exchange.sendResponseHeaders(200, bytes.length);
        exchange.getResponseBody().write(bytes);

    } catch (Exception e) {

        String response =
                "{\"success\":false,\"message\":\"Invalid category ID\"}";

        byte[] bytes = response.getBytes("UTF-8");

        exchange.getResponseHeaders().set(
                "Content-Type",
                "application/json; charset=UTF-8"
        );

        exchange.sendResponseHeaders(400, bytes.length);
        exchange.getResponseBody().write(bytes);

    } finally {
        exchange.close();
    }
});

// Customer Place Order API
server.createContext("/api/orders", exchange -> {

    if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
        sendResponse(exchange, 405, "Method Not Allowed", "text/plain");
        return;
    }

    // Phase 1 Security: Enforce Customer Authentication
    String sessionId = null;
    String cookieHeader = exchange.getRequestHeaders().getFirst("Cookie");
    if (cookieHeader != null) {
        for (String cookie : cookieHeader.split(";")) {
            String[] parts = cookie.trim().split("=", 2);
            if (parts.length == 2 && parts[0].equals("SOLESTYLE_CUSTOMER_SESSION")) {
                sessionId = parts[1];
                break;
            }
        }
    }

    Customer customer = null;
    if (sessionId != null) {
        customer = customerSessions.get(sessionId);
    }

    if (customer == null) {
        sendResponse(exchange, 401,
            "{\"success\":false,\"code\":\"AUTH_REQUIRED\",\"message\":\"Authentication required to place an order. Please log in or register before checkout.\"}",
            "application/json");
        return;
    }

    try {
        InputStream input = exchange.getRequestBody();
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();

        byte[] data = new byte[1024];
        int length;

        while ((length = input.read(data)) != -1) {
            buffer.write(data, 0, length);
        }

        String body = new String(
            buffer.toByteArray(),
            StandardCharsets.UTF_8
        );

        Map<String, String> form = new ConcurrentHashMap<String, String>();

        for (String pair : body.split("&")) {
            String[] parts = pair.split("=", 2);

            if (parts.length == 2) {
                form.put(
                    URLDecoder.decode(parts[0], "UTF-8"),
                    URLDecoder.decode(parts[1], "UTF-8")
                );
            }
        }

        String customerName = form.get("customerName");
        String phone = form.get("phone");
        String email = form.get("email");
        String address = form.get("address");
        String itemsData = form.get("items");

        if (customerName == null || customerName.trim().isEmpty()
                || phone == null || phone.trim().isEmpty()
                || address == null || address.trim().isEmpty()
                || itemsData == null || itemsData.trim().isEmpty()) {

            sendResponse(exchange, 400,
    "{\"success\":false,\"message\":\"Please fill all required details\"}",
    "application/json");
            return;
        }

        ArrayList<OrderItem> items = new ArrayList<OrderItem>();

        for (String itemData : itemsData.split(",")) {

            String[] values = itemData.split(":");

            if (values.length != 2) {
                throw new IllegalArgumentException("Invalid cart item");
            }

            int productId = Integer.parseInt(values[0]);
            int quantity = Integer.parseInt(values[1]);

            if (productId <= 0 || quantity <= 0) {
                throw new IllegalArgumentException("Invalid product or quantity");
            }

            items.add(new OrderItem(
                0, 0, productId, "", quantity, 0
            ));
        }

        OrderDAO dao = new OrderDAO();

        int orderId = dao.placeOrder(
            customerName, phone, email, address, items
        );

        if (orderId > 0) {
            sendResponse(exchange, 200,
    "{\"success\":true,\"orderId\":" + orderId + "}",
    "application/json");
        } else {
            sendResponse(exchange, 400,
    "{\"success\":false,\"message\":\"Order failed. Please check product stock.\"}",
    "application/json");
        }

    } catch (Exception e) {
        e.printStackTrace();

        sendResponse(exchange, 400,
    "{\"success\":false,\"message\":\"Invalid order details\"}",
    "application/json");
    }
});

// Customer - Track Order
server.createContext("/api/orders/track", exchange -> {

    if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
        sendResponse(exchange, 405,
            "{\"success\":false,\"message\":\"Method not allowed\"}",
            "application/json; charset=UTF-8");
        return;
    }

    try {

        InputStream input = exchange.getRequestBody();
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();

        byte[] data = new byte[1024];
        int length;

        while ((length = input.read(data)) != -1) {
            buffer.write(data, 0, length);
        }

        String body = new String(
            buffer.toByteArray(),
            StandardCharsets.UTF_8
        );

        Map<String, String> form =
            new ConcurrentHashMap<String, String>();

        for (String pair : body.split("&")) {

            String[] parts = pair.split("=", 2);

            if (parts.length == 2) {
                form.put(
                    URLDecoder.decode(parts[0], "UTF-8"),
                    URLDecoder.decode(parts[1], "UTF-8")
                );
            }
        }

        String orderIdText = form.get("orderId");
        String phone = form.get("phone");

        if (orderIdText == null || phone == null ||
                orderIdText.trim().isEmpty() ||
                phone.trim().isEmpty()) {

            sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Order ID and phone are required\"}",
                "application/json; charset=UTF-8");
            return;
        }

        int orderId = Integer.parseInt(orderIdText);

        if (orderId <= 0) {
            throw new IllegalArgumentException("Invalid order ID");
        }

        OrderDAO dao = new OrderDAO();

        Order order = dao.trackOrder(orderId, phone.trim());

        if (order == null) {

            sendResponse(exchange, 404,
                "{\"success\":false,\"message\":\"Order not found. Please check your details.\"}",
                "application/json; charset=UTF-8");
            return;
        }

        StringBuilder json = new StringBuilder();

        json.append("{\"success\":true,\"order\":{");

        json.append("\"orderId\":").append(order.getOrderId()).append(",");
        json.append("\"customerName\":\"").append(escape(order.getCustomerName())).append("\",");
        json.append("\"phone\":\"").append(escape(order.getPhone())).append("\",");
        json.append("\"totalAmount\":").append(order.getTotalAmount()).append(",");
        json.append("\"orderStatus\":\"").append(escape(order.getOrderStatus())).append("\",");
        json.append("\"orderDate\":\"").append(escape(order.getOrderDate())).append("\",");
        json.append("\"items\":[");

        ArrayList<OrderItem> items = order.getItems();

        for (int i = 0; i < items.size(); i++) {

            OrderItem item = items.get(i);

            if (i > 0) {
                json.append(",");
            }

            json.append("{");

            json.append("\"productId\":").append(item.getProductId()).append(",");
            json.append("\"productName\":\"").append(escape(item.getProductName())).append("\",");
            json.append("\"quantity\":").append(item.getQuantity()).append(",");
            json.append("\"price\":").append(item.getPrice());

            json.append("}");
        }

        json.append("]}}");

        sendResponse(exchange, 200,
            json.toString(),
            "application/json; charset=UTF-8");

    } catch (Exception e) {

        e.printStackTrace();

        sendResponse(exchange, 400,
            "{\"success\":false,\"message\":\"Invalid tracking details\"}",
            "application/json; charset=UTF-8");
    }
});

// Customer Order History API
server.createContext("/api/orders/history", exchange -> {

    if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
        sendResponse(exchange, 405,
                "{\"success\":false,\"message\":\"Method not allowed\"}",
                "application/json; charset=UTF-8");
        return;
    }

    ByteArrayOutputStream buffer = new ByteArrayOutputStream();
    InputStream input = exchange.getRequestBody();

    byte[] data = new byte[1024];
    int length;

    while ((length = input.read(data)) != -1) {
        buffer.write(data, 0, length);
    }

    String body = new String(
            buffer.toByteArray(), StandardCharsets.UTF_8);

    String phone = "";
    String email = "";

    for (String pair : body.split("&")) {

        String[] parts = pair.split("=", 2);

        if (parts.length == 2) {

            String key = URLDecoder.decode(parts[0], "UTF-8");
            String value = URLDecoder.decode(parts[1], "UTF-8");

            if (key.equals("phone")) {
                phone = value;
            }

            if (key.equals("email")) {
                email = value;
            }
        }
    }

    if (phone.trim().isEmpty() || email.trim().isEmpty()) {
        sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Phone and email required\"}",
                "application/json; charset=UTF-8");
        return;
    }

    OrderDAO dao = new OrderDAO();

    ArrayList<Order> orders =
            dao.getCustomerOrderHistory(phone, email);

    StringBuilder json = new StringBuilder();

    json.append("{\"success\":true,\"orders\":[");

    for (int i = 0; i < orders.size(); i++) {

        Order order = orders.get(i);

        if (i > 0) {
            json.append(",");
        }

        json.append("{");

        json.append("\"orderId\":").append(order.getOrderId()).append(",");
        json.append("\"customerName\":\"").append(escape(order.getCustomerName())).append("\",");
        json.append("\"totalAmount\":").append(order.getTotalAmount()).append(",");
        json.append("\"orderStatus\":\"").append(escape(order.getOrderStatus())).append("\",");
        json.append("\"orderDate\":\"").append(escape(order.getOrderDate())).append("\",");
        json.append("\"items\":[");

        ArrayList<OrderItem> items = order.getItems();

        for (int j = 0; j < items.size(); j++) {

            OrderItem item = items.get(j);

            if (j > 0) {
                json.append(",");
            }

            json.append("{");
            json.append("\"productName\":\"").append(escape(item.getProductName())).append("\",");
            json.append("\"quantity\":").append(item.getQuantity()).append(",");
            json.append("\"price\":").append(item.getPrice());
            json.append("}");
        }

        json.append("]}");
    }

    json.append("]}");

    sendResponse(exchange, 200,
            json.toString(),
            "application/json; charset=UTF-8");
});

// Customer Cancel Order API
server.createContext("/api/orders/cancel", exchange -> {

    if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
        sendResponse(exchange, 405,
                "{\"success\":false,\"message\":\"Method not allowed\"}",
                "application/json; charset=UTF-8");
        return;
    }

    ByteArrayOutputStream buffer = new ByteArrayOutputStream();
    InputStream input = exchange.getRequestBody();

    byte[] data = new byte[1024];
    int length;

    while ((length = input.read(data)) != -1) {
        buffer.write(data, 0, length);
    }

    String body = new String(
            buffer.toByteArray(), StandardCharsets.UTF_8);

    String orderIdText = "";
    String phone = "";

    for (String pair : body.split("&")) {

        String[] parts = pair.split("=", 2);

        if (parts.length == 2) {

            String key = URLDecoder.decode(parts[0], "UTF-8");
            String value = URLDecoder.decode(parts[1], "UTF-8");

            if (key.equals("orderId")) {
                orderIdText = value;
            }

            if (key.equals("phone")) {
                phone = value;
            }
        }
    }

    int orderId;

    try {
        orderId = Integer.parseInt(orderIdText);
    } catch (NumberFormatException e) {
        sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Invalid Order ID\"}",
                "application/json; charset=UTF-8");
        return;
    }

    if (phone.trim().isEmpty()) {
        sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Phone number required\"}",
                "application/json; charset=UTF-8");
        return;
    }

    OrderDAO dao = new OrderDAO();

    boolean cancelled = dao.cancelCustomerOrder(orderId, phone);

    if (cancelled) {
        sendResponse(exchange, 200,
                "{\"success\":true,\"message\":\"Order cancelled successfully\"}",
                "application/json; charset=UTF-8");
    } else {
        sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Order not found or cannot be cancelled\"}",
                "application/json; charset=UTF-8");
    }
});

// Admin - Get All Orders
server.createContext("/api/admin/orders", exchange -> {

    String sessionId = null;

    String cookieHeader =
            exchange.getRequestHeaders().getFirst("Cookie");

    if (cookieHeader != null) {
        for (String cookie : cookieHeader.split(";")) {
            String[] parts = cookie.trim().split("=", 2);

            if (parts.length == 2 &&
                    parts[0].equals("SOLESTYLE_SESSION")) {
                sessionId = parts[1];
                break;
            }
        }
    }

    if (!Main.isValidSession(sessionId)) {
        sendResponse(exchange, 401,
                "{\"success\":false,\"message\":\"Please login first\"}",
                "application/json; charset=UTF-8");
        return;
    }

    OrderDAO dao = new OrderDAO();
    ArrayList<Order> orders = dao.getAllOrders();

    StringBuilder json = new StringBuilder();

    json.append("{\"success\":true,\"orders\":[");

    for (int i = 0; i < orders.size(); i++) {

        Order order = orders.get(i);

        if (i > 0) {
            json.append(",");
        }

        json.append("{");

        json.append("\"orderId\":").append(order.getOrderId()).append(",");
        json.append("\"customerName\":\"").append(escape(order.getCustomerName())).append("\",");
        json.append("\"phone\":\"").append(escape(order.getPhone())).append("\",");
        json.append("\"email\":\"").append(escape(order.getEmail() == null ? "" : order.getEmail())).append("\",");
        json.append("\"address\":\"").append(escape(order.getAddress())).append("\",");
        json.append("\"totalAmount\":").append(order.getTotalAmount()).append(",");
        json.append("\"orderStatus\":\"").append(escape(order.getOrderStatus())).append("\",");
        json.append("\"orderDate\":\"").append(escape(order.getOrderDate())).append("\",");
        json.append("\"items\":[");

        ArrayList<OrderItem> items = order.getItems();

        for (int j = 0; j < items.size(); j++) {

            OrderItem item = items.get(j);

            if (j > 0) {
                json.append(",");
            }

            json.append("{");

            json.append("\"productId\":").append(item.getProductId()).append(",");
            json.append("\"productName\":\"").append(escape(item.getProductName())).append("\",");
            json.append("\"quantity\":").append(item.getQuantity()).append(",");
            json.append("\"price\":").append(item.getPrice());

            json.append("}");
        }

        json.append("]}");
    }

    json.append("]}");

    sendResponse(exchange, 200,
            json.toString(),
            "application/json; charset=UTF-8");
});

// Admin - Update Order Status
server.createContext("/api/admin/orders/update-status", exchange -> {

    if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
        sendResponse(exchange, 405,
                "{\"success\":false,\"message\":\"Method not allowed\"}",
                "application/json; charset=UTF-8");
        return;
    }

    String sessionId = null;

    String cookieHeader =
            exchange.getRequestHeaders().getFirst("Cookie");

    if (cookieHeader != null) {
        for (String cookie : cookieHeader.split(";")) {
            String[] parts = cookie.trim().split("=", 2);

            if (parts.length == 2 &&
                    parts[0].equals("SOLESTYLE_SESSION")) {
                sessionId = parts[1];
                break;
            }
        }
    }

    if (!Main.isValidSession(sessionId)) {
        sendResponse(exchange, 401,
                "{\"success\":false,\"message\":\"Please login first\"}",
                "application/json; charset=UTF-8");
        return;
    }

    java.io.ByteArrayOutputStream buffer =
        new java.io.ByteArrayOutputStream();

byte[] data = new byte[1024];
int bytesRead;

while ((bytesRead = exchange.getRequestBody().read(data)) != -1) {
    buffer.write(data, 0, bytesRead);
}

String body = new String(
        buffer.toByteArray(),
        java.nio.charset.StandardCharsets.UTF_8
);

    String orderIdValue = null;
    String status = null;

    java.util.regex.Matcher matcher =
            java.util.regex.Pattern.compile(
                    "\"(orderId|status)\"\\s*:\\s*\"?([^\",}]+)\"?"
            ).matcher(body);

    while (matcher.find()) {
        if (matcher.group(1).equals("orderId")) {
            orderIdValue = matcher.group(2).trim();
        } else if (matcher.group(1).equals("status")) {
            status = matcher.group(2).trim();
        }
    }

    if (orderIdValue == null || status == null) {
        sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Invalid data\"}",
                "application/json; charset=UTF-8");
        return;
    }

    int orderId;

    try {
        orderId = Integer.parseInt(orderIdValue);
    } catch (NumberFormatException e) {
        sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Invalid order ID\"}",
                "application/json; charset=UTF-8");
        return;
    }

    if (!java.util.Arrays.asList(
            "Pending", "Confirmed", "Shipped",
            "Delivered", "Cancelled"
    ).contains(status)) {
        sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Invalid order status\"}",
                "application/json; charset=UTF-8");
        return;
    }

    OrderDAO dao = new OrderDAO();

    boolean updated = dao.updateOrderStatus(orderId, status);

    if (updated) {
        sendResponse(exchange, 200,
                "{\"success\":true,\"message\":\"Order status updated successfully\"}",
                "application/json; charset=UTF-8");
    } else {
        sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Order status update failed\"}",
                "application/json; charset=UTF-8");
    }
});

// Admin - Delete Order Permanently
server.createContext("/api/admin/orders/delete", exchange -> {

    if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
        sendResponse(exchange, 405,
                "{\"success\":false,\"message\":\"Method not allowed\"}",
                "application/json; charset=UTF-8");
        return;
    }

    // Check Admin Session
    String sessionId = null;

    String cookieHeader =
            exchange.getRequestHeaders().getFirst("Cookie");

    if (cookieHeader != null) {
        for (String cookie : cookieHeader.split(";")) {
            String[] parts = cookie.trim().split("=", 2);

            if (parts.length == 2 &&
                    parts[0].equals("SOLESTYLE_SESSION")) {
                sessionId = parts[1];
                break;
            }
        }
    }

    if (!Main.isValidSession(sessionId)) {
        sendResponse(exchange, 401,
                "{\"success\":false,\"message\":\"Please login first\"}",
                "application/json; charset=UTF-8");
        return;
    }

    // Read Request Body
    java.io.ByteArrayOutputStream buffer =
            new java.io.ByteArrayOutputStream();

    byte[] data = new byte[1024];
    int bytesRead;

    while ((bytesRead = exchange.getRequestBody().read(data)) != -1) {
        buffer.write(data, 0, bytesRead);
    }

    String body = new String(
            buffer.toByteArray(),
            java.nio.charset.StandardCharsets.UTF_8
    );

    // Get Order ID
    java.util.regex.Matcher matcher =
            java.util.regex.Pattern.compile(
                    "\"orderId\"\\s*:\\s*\"?(\\d+)\"?"
            ).matcher(body);

    if (!matcher.find()) {
        sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Invalid order ID\"}",
                "application/json; charset=UTF-8");
        return;
    }

    int orderId;

    try {
        orderId = Integer.parseInt(matcher.group(1));
    } catch (NumberFormatException e) {
        sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Invalid order ID\"}",
                "application/json; charset=UTF-8");
        return;
    }

    // Delete Order
    OrderDAO dao = new OrderDAO();

    boolean deleted = dao.deleteOrder(orderId);

    if (deleted) {
        sendResponse(exchange, 200,
                "{\"success\":true,\"message\":\"Order deleted successfully\"}",
                "application/json; charset=UTF-8");
    } else {
        sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Order deletion failed\"}",
                "application/json; charset=UTF-8");
    }
});

        // Admin - Add New Product API
        server.createContext("/api/admin/products/add", exchange -> {

            if (!exchange.getRequestMethod().equals("POST")) {
                sendResponse(exchange, 405,
                    "{\"success\":false,\"message\":\"POST method required\"}",
                    "application/json; charset=UTF-8");
                return;
            }

            // Check Admin Session
            String sessionId = null;

            String cookieHeader =
                exchange.getRequestHeaders().getFirst("Cookie");

            if (cookieHeader != null) {
                for (String cookie : cookieHeader.split(";")) {
                    String[] parts = cookie.trim().split("=", 2);

                    if (parts.length == 2 &&
                        parts[0].equals("SOLESTYLE_SESSION")) {
                        sessionId = parts[1];
                        break;
                    }
                }
            }

            String username = null;

            if (sessionId != null) {
                username = adminSessions.get(sessionId);
            }

            if (username == null) {
                sendResponse(exchange, 401,
                    "{\"success\":false,\"message\":\"Please login first\"}",
                    "application/json; charset=UTF-8");
                return;
            }

            try {
                // Read Form Data
                InputStream input = exchange.getRequestBody();
                ByteArrayOutputStream buffer =
                    new ByteArrayOutputStream();

                byte[] chunk = new byte[4096];
                int bytesRead;

                while ((bytesRead = input.read(chunk)) != -1) {
                    buffer.write(chunk, 0, bytesRead);
                }

                String formData = new String(
                    buffer.toByteArray(), StandardCharsets.UTF_8
                );

                int brandId = 0;
                int categoryId = 0;
                int stock = -1;

                String productName = "";
                String description = "";
                String image = "";
                String priceText = "";

                for (String param : formData.split("&")) {
                    String[] parts = param.split("=", 2);

                    if (parts.length == 2) {
                        String key = URLDecoder.decode(parts[0], "UTF-8");
                        String value = URLDecoder.decode(parts[1], "UTF-8");

                        if (key.equals("productName")) productName = value;
                        if (key.equals("brandId")) brandId = Integer.parseInt(value);
                        if (key.equals("categoryId")) categoryId = Integer.parseInt(value);
                        if (key.equals("description")) description = value;
                        if (key.equals("price")) priceText = value;
                        if (key.equals("image")) image = value;
                        if (key.equals("stock")) stock = Integer.parseInt(value);
                    }
                }

                // Validate Product Details
                if (productName.trim().isEmpty() ||
                    description.trim().isEmpty() ||
                    image.trim().isEmpty() ||
                    brandId <= 0 || categoryId <= 0 ||
                    stock < 0) {

                    sendResponse(exchange, 400,
                        "{\"success\":false,\"message\":\"Please enter valid product details\"}",
                        "application/json; charset=UTF-8");
                    return;
                }

                double price = Double.parseDouble(priceText);

                if (price <= 0 || Double.isInfinite(price) ||
                    Double.isNaN(price)) {
                    sendResponse(exchange, 400,
                        "{\"success\":false,\"message\":\"Invalid price\"}",
                        "application/json; charset=UTF-8");
                    return;
                }

                // Save Product in Database
                ProductDAO dao = new ProductDAO();

                boolean saved = dao.addProduct(
                    categoryId,
                    brandId,
                    productName.trim(),
                    description.trim(),
                    price,
                    image.trim(),
                    stock
                );

                if (saved) {
                    sendResponse(exchange, 200,
                        "{\"success\":true,\"message\":\"Product added successfully\"}",
                        "application/json; charset=UTF-8");
                } else {
                    sendResponse(exchange, 500,
                        "{\"success\":false,\"message\":\"Unable to add product\"}",
                        "application/json; charset=UTF-8");
                }

            } catch (Exception e) {
                e.printStackTrace();

                sendResponse(exchange, 400,
                    "{\"success\":false,\"message\":\"Invalid product data\"}",
                    "application/json; charset=UTF-8");
            }
        });

        // Admin - Update Product API
server.createContext("/api/admin/products/update", exchange -> {

    if (!exchange.getRequestMethod().equals("POST")) {
        sendResponse(exchange, 405,
            "{\"success\":false,\"message\":\"POST method required\"}",
            "application/json; charset=UTF-8");
        return;
    }

    String sessionId = null;
    String cookieHeader = exchange.getRequestHeaders().getFirst("Cookie");

    if (cookieHeader != null) {
        for (String cookie : cookieHeader.split(";")) {
            String[] parts = cookie.trim().split("=", 2);
            if (parts.length == 2 &&
                parts[0].equals("SOLESTYLE_SESSION")) {
                sessionId = parts[1];
                break;
            }
        }
    }

    String username = sessionId == null ? null : adminSessions.get(sessionId);

    if (username == null) {
        sendResponse(exchange, 401,
            "{\"success\":false,\"message\":\"Please login first\"}",
            "application/json; charset=UTF-8");
        return;
    }

    try {
        InputStream input = exchange.getRequestBody();
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        byte[] chunk = new byte[4096];
        int bytesRead;

        while ((bytesRead = input.read(chunk)) != -1) {
            buffer.write(chunk, 0, bytesRead);
        }

        String formData = new String(
            buffer.toByteArray(), StandardCharsets.UTF_8);

        int productId = 0;
        int brandId = 0;
        int categoryId = 0;
        int stock = -1;

        String productName = "";
        String description = "";
        String image = "";
        String priceText = "";

        for (String param : formData.split("&")) {
            String[] parts = param.split("=", 2);

            if (parts.length == 2) {
                String key = URLDecoder.decode(parts[0], "UTF-8");
                String value = URLDecoder.decode(parts[1], "UTF-8");

                if (key.equals("productId")) productId = Integer.parseInt(value);
                if (key.equals("productName")) productName = value;
                if (key.equals("brandId")) brandId = Integer.parseInt(value);
                if (key.equals("categoryId")) categoryId = Integer.parseInt(value);
                if (key.equals("description")) description = value;
                if (key.equals("price")) priceText = value;
                if (key.equals("image")) image = value;
                if (key.equals("stock")) stock = Integer.parseInt(value);
            }
        }

        if (productId <= 0 || brandId <= 0 || categoryId <= 0 ||
            productName.trim().isEmpty() || description.trim().isEmpty() ||
            image.trim().isEmpty() || stock < 0) {

            sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Invalid product details\"}",
                "application/json; charset=UTF-8");
            return;
        }

        double price = Double.parseDouble(priceText);

        if (price <= 0 || Double.isInfinite(price) || Double.isNaN(price)) {
            sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Invalid price\"}",
                "application/json; charset=UTF-8");
            return;
        }

        ProductDAO dao = new ProductDAO();

        boolean updated = dao.updateProduct(
            productId, categoryId, brandId,
            productName.trim(), description.trim(),
            price, image.trim(), stock
        );

        if (updated) {
            sendResponse(exchange, 200,
                "{\"success\":true,\"message\":\"Product updated successfully\"}",
                "application/json; charset=UTF-8");
        } else {
            sendResponse(exchange, 404,
                "{\"success\":false,\"message\":\"Product not found or not updated\"}",
                "application/json; charset=UTF-8");
        }

    } catch (Exception e) {
        e.printStackTrace();
        sendResponse(exchange, 400,
            "{\"success\":false,\"message\":\"Invalid product data\"}",
            "application/json; charset=UTF-8");
    }
});

        // Admin - Delete Product API
server.createContext("/api/admin/products/delete", exchange -> {

    if (!exchange.getRequestMethod().equals("POST")) {
        sendResponse(exchange, 405,
            "{\"success\":false,\"message\":\"POST method required\"}",
            "application/json; charset=UTF-8");
        return;
    }

    String sessionId = null;
    String cookieHeader = exchange.getRequestHeaders().getFirst("Cookie");

    if (cookieHeader != null) {
        for (String cookie : cookieHeader.split(";")) {
            String[] parts = cookie.trim().split("=", 2);

            if (parts.length == 2 &&
                parts[0].equals("SOLESTYLE_SESSION")) {
                sessionId = parts[1];
                break;
            }
        }
    }

    String username = sessionId == null ? null : adminSessions.get(sessionId);

    if (username == null) {
        sendResponse(exchange, 401,
            "{\"success\":false,\"message\":\"Please login first\"}",
            "application/json; charset=UTF-8");
        return;
    }

    try {
        InputStream input = exchange.getRequestBody();
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();

        byte[] chunk = new byte[4096];
        int bytesRead;

        while ((bytesRead = input.read(chunk)) != -1) {
            buffer.write(chunk, 0, bytesRead);
        }

        String formData = new String(
            buffer.toByteArray(), StandardCharsets.UTF_8);

        int productId = 0;

        for (String param : formData.split("&")) {
            String[] parts = param.split("=", 2);

            if (parts.length == 2) {
                String key = URLDecoder.decode(parts[0], "UTF-8");
                String value = URLDecoder.decode(parts[1], "UTF-8");

                if (key.equals("productId")) {
                    productId = Integer.parseInt(value);
                }
            }
        }

        if (productId <= 0) {
            sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Invalid product ID\"}",
                "application/json; charset=UTF-8");
            return;
        }

        ProductDAO dao = new ProductDAO();
        boolean deleted = dao.deleteProduct(productId);

        if (deleted) {
            sendResponse(exchange, 200,
                "{\"success\":true,\"message\":\"Product deleted successfully\"}",
                "application/json; charset=UTF-8");
        } else {
            sendResponse(exchange, 404,
                "{\"success\":false,\"message\":\"Product not found\"}",
                "application/json; charset=UTF-8");
        }

    } catch (Exception e) {
        e.printStackTrace();

        sendResponse(exchange, 400,
            "{\"success\":false,\"message\":\"Invalid request\"}",
            "application/json; charset=UTF-8");
    }
});

server.createContext("/api/admin/products/upload-image",
    new ImageUploadHandler());

        // Static website files
        server.createContext("/", exchange -> {

            String urlPath = exchange.getRequestURI().getPath();

            if (urlPath.equals("/")) {
                urlPath = "/index.html";
            }

            Path root = Paths.get("public")
                    .toAbsolutePath().normalize();

            Path file = root.resolve(
                    urlPath.substring(1)
            ).normalize();

            byte[] response;
            int status;

            if (!file.startsWith(root) ||
                !Files.isRegularFile(file)) {

                status = 404;
                response = "404 - Page Not Found"
                        .getBytes("UTF-8");

            } else {

                status = 200;
                response = Files.readAllBytes(file);
            }

            String contentType = "text/plain; charset=UTF-8";

            if (urlPath.endsWith(".html")) {
                contentType = "text/html; charset=UTF-8";
            } else if (urlPath.endsWith(".css")) {
                contentType = "text/css; charset=UTF-8";
            } else if (urlPath.endsWith(".js")) {
    contentType = "application/javascript; charset=UTF-8";
} else if (urlPath.endsWith(".jpg") ||
           urlPath.endsWith(".jpeg")) {
    contentType = "image/jpeg";
} else if (urlPath.endsWith(".png")) {
    contentType = "image/png";
} else if (urlPath.endsWith(".webp")) {
    contentType = "image/webp";
}

            exchange.getResponseHeaders().set(
                "Content-Type", contentType
            );

            exchange.sendResponseHeaders(
                status, response.length
            );

            OutputStream os = exchange.getResponseBody();
            os.write(response);
            os.close();
        });

        // Customer Registration API
server.createContext("/api/customer/register", exchange -> {

    if (!exchange.getRequestMethod().equalsIgnoreCase("POST")) {
        sendResponse(exchange, 405,
            "{\"success\":false,\"message\":\"Method not allowed\"}",
            "application/json");
        return;
    }

    try {
        InputStream is = exchange.getRequestBody();
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();

        byte[] data = new byte[1024];
        int bytesRead;

        while ((bytesRead = is.read(data)) != -1) {
            buffer.write(data, 0, bytesRead);
        }

        String body = new String(
            buffer.toByteArray(), StandardCharsets.UTF_8);

        Map<String, String> params = new java.util.HashMap<String, String>();

        for (String pair : body.split("&")) {
            String[] parts = pair.split("=", 2);

            if (parts.length == 2) {
                params.put(
                    URLDecoder.decode(parts[0], "UTF-8"),
                    URLDecoder.decode(parts[1], "UTF-8")
                );
            }
        }

        String name = params.get("name");
        String phone = params.get("phone");
        String email = params.get("email");
        String password = params.get("password");

        if (name == null || phone == null ||
            email == null || password == null ||
            name.trim().isEmpty() || phone.trim().isEmpty() ||
            email.trim().isEmpty() || password.length() < 8) {

            sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Please enter valid details. Password must be at least 8 characters.\"}",
                "application/json");
            return;
        }

        CustomerDAO dao = new CustomerDAO();

        boolean success = dao.registerCustomer(
            name.trim(), phone.trim(), email.trim(), password);

        if (success) {
            sendResponse(exchange, 200,
                "{\"success\":true,\"message\":\"Registration successful\"}",
                "application/json");
        } else {
            sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Registration failed. Email may already be registered.\"}",
                "application/json");
        }

    } catch (Exception e) {
        e.printStackTrace();

        sendResponse(exchange, 500,
            "{\"success\":false,\"message\":\"Server error\"}",
            "application/json");
    }
});

    // Customer Login API
server.createContext("/api/customer/login", exchange -> {

    if (!exchange.getRequestMethod().equalsIgnoreCase("POST")) {
        sendResponse(exchange, 405,
            "{\"success\":false,\"message\":\"Method not allowed\"}",
            "application/json");
        return;
    }

    try {
        InputStream is = exchange.getRequestBody();
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();

        byte[] data = new byte[1024];
        int bytesRead;

        while ((bytesRead = is.read(data)) != -1) {
            buffer.write(data, 0, bytesRead);
        }

        String body = new String(
            buffer.toByteArray(), StandardCharsets.UTF_8);

        Map<String, String> params =
            new java.util.HashMap<String, String>();

        for (String pair : body.split("&")) {
            String[] parts = pair.split("=", 2);

            if (parts.length == 2) {
                params.put(
                    URLDecoder.decode(parts[0], "UTF-8"),
                    URLDecoder.decode(parts[1], "UTF-8")
                );
            }
        }

        String email = params.get("email");
        String password = params.get("password");

        if (email == null || password == null ||
            email.trim().isEmpty() || password.isEmpty()) {

            sendResponse(exchange, 400,
                "{\"success\":false,\"message\":\"Email and password required\"}",
                "application/json");
            return;
        }

        CustomerDAO dao = new CustomerDAO();

        Customer customer = dao.loginCustomer(
            email.trim(), password);

        if (customer != null) {

            String sessionId = UUID.randomUUID().toString();

            customerSessions.put(sessionId, customer);

            exchange.getResponseHeaders().add(
                "Set-Cookie",
                "SOLESTYLE_CUSTOMER_SESSION=" + sessionId +
                "; Path=/; HttpOnly; SameSite=Lax; Max-Age=1800"
            );

            String response =
                "{\"success\":true,\"message\":\"Login successful\"," +
                "\"customer\":{\"customerId\":" + customer.getCustomerId() +
                ",\"customerName\":\"" + escape(customer.getCustomerName()) +
                "\",\"phone\":\"" + escape(customer.getPhone()) +
                "\",\"email\":\"" + escape(customer.getEmail()) + "\"}}";

            sendResponse(exchange, 200, response, "application/json");

        } else {
            sendResponse(exchange, 401,
                "{\"success\":false,\"message\":\"Invalid email or password\"}",
                "application/json");
        }

    } catch (Exception e) {
        e.printStackTrace();

        sendResponse(exchange, 500,
            "{\"success\":false,\"message\":\"Server error\"}",
            "application/json");
    }
});

    // Customer Check API
server.createContext("/api/customer/check", exchange -> {

    String sessionId = null;

    String cookieHeader =
        exchange.getRequestHeaders().getFirst("Cookie");

    if (cookieHeader != null) {
        for (String cookie : cookieHeader.split(";")) {

            String[] parts = cookie.trim().split("=", 2);

            if (parts.length == 2 &&
                parts[0].equals("SOLESTYLE_CUSTOMER_SESSION")) {

                sessionId = parts[1];
                break;
            }
        }
    }

    Customer customer = null;

    if (sessionId != null) {
        customer = customerSessions.get(sessionId);
    }

    if (customer != null) {

        String response =
            "{\"success\":true,\"customer\":{\"customerId\":" +
            customer.getCustomerId() +
            ",\"customerName\":\"" + escape(customer.getCustomerName()) +
            "\",\"phone\":\"" + escape(customer.getPhone()) +
            "\",\"email\":\"" + escape(customer.getEmail()) + "\"}}";

        sendResponse(exchange, 200, response, "application/json");

    } else {

        sendResponse(exchange, 401,
            "{\"success\":false,\"message\":\"Customer not logged in\"}",
            "application/json");
    }
});

    // Customer Logout API
server.createContext("/api/customer/logout", exchange -> {

    String sessionId = null;

    String cookieHeader =
        exchange.getRequestHeaders().getFirst("Cookie");

    if (cookieHeader != null) {
        for (String cookie : cookieHeader.split(";")) {

            String[] parts = cookie.trim().split("=", 2);

            if (parts.length == 2 &&
                parts[0].equals("SOLESTYLE_CUSTOMER_SESSION")) {

                sessionId = parts[1];
                break;
            }
        }
    }

    if (sessionId != null) {
        customerSessions.remove(sessionId);
    }

    exchange.getResponseHeaders().add(
        "Set-Cookie",
        "SOLESTYLE_CUSTOMER_SESSION=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"
    );

    sendResponse(exchange, 200,
        "{\"success\":true,\"message\":\"Logout successful\"}",
        "application/json");
});

        server.start();

        System.out.println("SoleStyle Website Started!");
        System.out.println("http://localhost:8080");
    }

    // JSON special characters handle karne ke liye
    private static String escape(String value) {

        if (value == null) {
            return "";
        }

        return value.replace("\\", "\\\\")
                    .replace("\"", "\\\"")
                    .replace("\n", "\\n")
                    .replace("\r", "\\r")
                    .replace("\t", "\\t");
    }

    private static void sendResponse(
        HttpExchange exchange,
        int status,
        String response,
        String contentType
    ) throws IOException {

        byte[] bytes = response.getBytes(StandardCharsets.UTF_8);

        exchange.getResponseHeaders().set(
            "Content-Type", contentType
        );

        exchange.sendResponseHeaders(status, bytes.length);

        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }
}