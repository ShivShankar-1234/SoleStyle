import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;

public class DashboardDAO {

    // Total Products
    public int getTotalProducts() {
        return getCount("SELECT COUNT(*) FROM products");
    }

    // Total Brands
    public int getTotalBrands() {
        return getCount("SELECT COUNT(*) FROM brands");
    }

    // Total Categories
    public int getTotalCategories() {
        return getCount("SELECT COUNT(*) FROM categories");
    }

    // Total Orders (Exclude Cancelled Orders)
public int getTotalOrders() {
    return getCount(
        "SELECT COUNT(*) FROM orders " +
        "WHERE LOWER(TRIM(order_status)) <> 'cancelled' " +
        "OR order_status IS NULL"
    );
}

    // Common count method
    private int getCount(String sql) {

        int count = 0;

        try (Connection con = Database.getConnection();
             PreparedStatement ps = con.prepareStatement(sql);
             ResultSet rs = ps.executeQuery()) {

            if (rs.next()) {
                count = rs.getInt(1);
            }

        } catch (Exception e) {
            e.printStackTrace();
        }

        return count;
    }
}