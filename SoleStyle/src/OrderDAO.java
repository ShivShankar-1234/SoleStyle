import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;

public class OrderDAO {

    // Get All Orders
    public ArrayList<Order> getAllOrders() {

        ArrayList<Order> orders = new ArrayList<Order>();

        String sql = "SELECT * FROM orders ORDER BY order_date DESC";

        try (Connection con = Database.getConnection();
             PreparedStatement ps = con.prepareStatement(sql);
             ResultSet rs = ps.executeQuery()) {

            while (rs.next()) {

                Order order = new Order(
                    rs.getInt("order_id"),
                    rs.getString("customer_name"),
                    rs.getString("phone"),
                    rs.getString("email"),
                    rs.getString("address"),
                    rs.getDouble("total_amount"),
                    rs.getString("order_status"),
                    rs.getString("order_date")
                );

                order.setItems(getOrderItems(order.getOrderId()));

                orders.add(order);
            }

        } catch (SQLException e) {
            e.printStackTrace();
        }

        return orders;
    }

    // Get Ordered Shoes
    public ArrayList<OrderItem> getOrderItems(int orderId) {

        ArrayList<OrderItem> items = new ArrayList<OrderItem>();

        String sql =
            "SELECT oi.*, p.product_name " +
            "FROM order_items oi " +
            "JOIN products p ON oi.product_id = p.product_id " +
            "WHERE oi.order_id = ?";

        try (Connection con = Database.getConnection();
             PreparedStatement ps = con.prepareStatement(sql)) {

            ps.setInt(1, orderId);

            try (ResultSet rs = ps.executeQuery()) {

                while (rs.next()) {

                    OrderItem item = new OrderItem(
                        rs.getInt("item_id"),
                        rs.getInt("order_id"),
                        rs.getInt("product_id"),
                        rs.getString("product_name"),
                        rs.getInt("quantity"),
                        rs.getDouble("price")
                    );

                    items.add(item);
                }
            }

        } catch (SQLException e) {
            e.printStackTrace();
        }

        return items;
    }

    // Update Order Status
    public boolean updateOrderStatus(int orderId, String status) {

        String sql =
            "UPDATE orders SET order_status = ? WHERE order_id = ?";

        try (Connection con = Database.getConnection();
             PreparedStatement ps = con.prepareStatement(sql)) {

            ps.setString(1, status);
            ps.setInt(2, orderId);

            return ps.executeUpdate() > 0;

        } catch (SQLException e) {
            e.printStackTrace();
        }

        return false;
    }

    // Delete Order Permanently
    public boolean deleteOrder(int orderId) {

        String deleteItemsSQL =
            "DELETE FROM order_items WHERE order_id = ?";

        String deleteOrderSQL =
            "DELETE FROM orders WHERE order_id = ?";

        try (Connection con = Database.getConnection()) {

            con.setAutoCommit(false);

            try {

                // First delete order items
                try (PreparedStatement ps =
                    con.prepareStatement(deleteItemsSQL)) {

                    ps.setInt(1, orderId);
                    ps.executeUpdate();
                }

                // Then delete main order
                int deletedRows;

                try (PreparedStatement ps =
                    con.prepareStatement(deleteOrderSQL)) {

                    ps.setInt(1, orderId);
                    deletedRows = ps.executeUpdate();
                }

                if (deletedRows > 0) {
                    con.commit();
                    return true;
                } else {
                    con.rollback();
                    return false;
                }

            } catch (SQLException e) {

                con.rollback();
                e.printStackTrace();
                return false;

            } finally {

                con.setAutoCommit(true);
            }

        } catch (SQLException e) {

            e.printStackTrace();
            return false;
        }
    }

    // Place Customer Order
public int placeOrder(String customerName, String phone,
                      String email, String address,
                      ArrayList<OrderItem> items) {

    if (items == null || items.isEmpty()) {
        return -1;
    }

    String checkStockSQL =
        "SELECT price, stock FROM products " +
        "WHERE product_id = ? AND status = 'active' FOR UPDATE";

    String updateStockSQL =
        "UPDATE products SET stock = stock - ? " +
        "WHERE product_id = ? AND stock >= ?";

    String insertOrderSQL =
        "INSERT INTO orders " +
        "(customer_name, phone, email, address, total_amount, order_status) " +
        "VALUES (?, ?, ?, ?, ?, 'Pending')";

    String insertItemSQL =
        "INSERT INTO order_items (order_id, product_id, quantity, price) " +
        "VALUES (?, ?, ?, ?)";

    try (Connection con = Database.getConnection()) {

        con.setAutoCommit(false);

        try {

            double totalAmount = 0;
            ArrayList<Double> prices = new ArrayList<Double>();

            // Check stock and calculate total
            for (OrderItem item : items) {

                if (item == null || item.getQuantity() <= 0) {
                    con.rollback();
                    return -1;
                }

                double price;
                int stock;

                try (PreparedStatement ps =
                    con.prepareStatement(checkStockSQL)) {

                    ps.setInt(1, item.getProductId());

                    try (ResultSet rs = ps.executeQuery()) {

                        if (!rs.next()) {
                            con.rollback();
                            return -1;
                        }

                        price = rs.getDouble("price");
                        stock = rs.getInt("stock");
                    }
                }

                if (stock < item.getQuantity()) {
                    con.rollback();
                    return -1;
                }

                // Reduce stock inside transaction
                try (PreparedStatement ps =
                    con.prepareStatement(updateStockSQL)) {

                    ps.setInt(1, item.getQuantity());
                    ps.setInt(2, item.getProductId());
                    ps.setInt(3, item.getQuantity());

                    if (ps.executeUpdate() == 0) {
                        con.rollback();
                        return -1;
                    }
                }

                prices.add(price);
                totalAmount += price * item.getQuantity();
            }

            // Insert main order
            int orderId;

            try (PreparedStatement ps =
                con.prepareStatement(
                    insertOrderSQL,
                    PreparedStatement.RETURN_GENERATED_KEYS)) {

                ps.setString(1, customerName);
                ps.setString(2, phone);
                ps.setString(3, email);
                ps.setString(4, address);
                ps.setDouble(5, totalAmount);

                ps.executeUpdate();

                try (ResultSet rs = ps.getGeneratedKeys()) {

                    if (!rs.next()) {
                        con.rollback();
                        return -1;
                    }

                    orderId = rs.getInt(1);
                }
            }

            // Insert order items
            try (PreparedStatement ps =
                con.prepareStatement(insertItemSQL)) {

                for (int i = 0; i < items.size(); i++) {

                    OrderItem item = items.get(i);

                    ps.setInt(1, orderId);
                    ps.setInt(2, item.getProductId());
                    ps.setInt(3, item.getQuantity());
                    ps.setDouble(4, prices.get(i));

                    ps.addBatch();
                }

                ps.executeBatch();
            }

            con.commit();

            return orderId;

        } catch (Exception e) {

            con.rollback();
            e.printStackTrace();
            return -1;

        } finally {

            con.setAutoCommit(true);
        }

    } catch (SQLException e) {

        e.printStackTrace();
        return -1;
    }
}

// Track Customer Order
    public Order trackOrder(int orderId, String phone) {

        String sql =
            "SELECT * FROM orders WHERE order_id = ? AND phone = ?";

        try (Connection con = Database.getConnection();
             PreparedStatement ps = con.prepareStatement(sql)) {

            ps.setInt(1, orderId);
            ps.setString(2, phone);

            try (ResultSet rs = ps.executeQuery()) {

                if (rs.next()) {

                    Order order = new Order(
                        rs.getInt("order_id"),
                        rs.getString("customer_name"),
                        rs.getString("phone"),
                        rs.getString("email"),
                        rs.getString("address"),
                        rs.getDouble("total_amount"),
                        rs.getString("order_status"),
                        rs.getString("order_date")
                    );

                    order.setItems(getOrderItems(orderId));

                    return order;
                }
            }

        } catch (SQLException e) {
            e.printStackTrace();
        }

        return null;
    }

    // Customer Cancel Order
public boolean cancelCustomerOrder(int orderId, String phone) {

    String checkSql =
        "SELECT order_status FROM orders " +
        "WHERE order_id = ? AND phone = ? FOR UPDATE";

    String itemsSql =
        "SELECT product_id, quantity FROM order_items WHERE order_id = ?";

    String stockSql =
        "UPDATE products SET stock = stock + ? WHERE product_id = ?";

    String cancelSql =
        "UPDATE orders SET order_status = 'Cancelled' WHERE order_id = ?";

    try (Connection con = Database.getConnection()) {

        con.setAutoCommit(false);

        try {
            String status = null;

            try (PreparedStatement ps = con.prepareStatement(checkSql)) {

                ps.setInt(1, orderId);
                ps.setString(2, phone);

                try (ResultSet rs = ps.executeQuery()) {
                    if (rs.next()) {
                        status = rs.getString("order_status");
                    }
                }
            }

            if (!"Pending".equalsIgnoreCase(status)) {
                con.rollback();
                return false;
            }

            try (PreparedStatement ps = con.prepareStatement(itemsSql)) {

                ps.setInt(1, orderId);

                try (ResultSet rs = ps.executeQuery()) {

                    while (rs.next()) {

                        try (PreparedStatement update =
                                con.prepareStatement(stockSql)) {

                            update.setInt(1, rs.getInt("quantity"));
                            update.setInt(2, rs.getInt("product_id"));

                            update.executeUpdate();
                        }
                    }
                }
            }

            try (PreparedStatement ps = con.prepareStatement(cancelSql)) {
                ps.setInt(1, orderId);
                ps.executeUpdate();
            }

            con.commit();
            return true;

        } catch (SQLException e) {
            con.rollback();
            e.printStackTrace();
            return false;
        }

    } catch (SQLException e) {
        e.printStackTrace();
        return false;
    }
}

    // Get Customer Order History
public ArrayList<Order> getCustomerOrderHistory(String phone, String email) {

    ArrayList<Order> orders = new ArrayList<Order>();

    String sql =
        "SELECT * FROM orders WHERE phone = ? AND email = ? " +
        "ORDER BY order_date DESC";

    try (Connection con = Database.getConnection();
         PreparedStatement ps = con.prepareStatement(sql)) {

        ps.setString(1, phone);
        ps.setString(2, email);

        try (ResultSet rs = ps.executeQuery()) {

            while (rs.next()) {

                int orderId = rs.getInt("order_id");

                Order order = new Order(
                    orderId,
                    rs.getString("customer_name"),
                    rs.getString("phone"),
                    rs.getString("email"),
                    rs.getString("address"),
                    rs.getDouble("total_amount"),
                    rs.getString("order_status"),
                    rs.getString("order_date")
                );

                order.setItems(getOrderItems(orderId));

                orders.add(order);
            }
        }

    } catch (SQLException e) {
        e.printStackTrace();
    }

    return orders;
}

}