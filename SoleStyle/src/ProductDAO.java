import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;

public class ProductDAO {

    // Display all products
    public ArrayList<Product> getAllProducts() {

        ArrayList<Product> products = new ArrayList<>();

        String sql = "SELECT p.*, b.brand_name, c.category_name " +
                     "FROM products p " +
                     "LEFT JOIN brands b ON p.brand_id = b.brand_id " +
                     "LEFT JOIN categories c ON p.category_id = c.category_id " +
                     "WHERE p.status = 'active'";

        try {
            Connection con = Database.getConnection();

            if (con == null) {
                return products;
            }

            PreparedStatement ps = con.prepareStatement(sql);
            ResultSet rs = ps.executeQuery();

            while (rs.next()) {

                Product product = new Product(
                    rs.getInt("product_id"),
                    rs.getString("product_name"),
                    rs.getString("brand_name"),
                    rs.getString("category_name"),
                    rs.getString("description"),
                    rs.getDouble("price"),
                    rs.getString("image"),
                    rs.getInt("stock")
                );

                products.add(product);
            }

            rs.close();
            ps.close();
            con.close();

        } catch (Exception e) {
            e.printStackTrace();
        }

        return products;
    }

    // Search products by brand
    public ArrayList<Product> searchByBrand(String brandName) {

        ArrayList<Product> products = new ArrayList<>();

        String sql = "SELECT p.*, b.brand_name, c.category_name " +
                     "FROM products p " +
                     "LEFT JOIN brands b ON p.brand_id = b.brand_id " +
                     "LEFT JOIN categories c ON p.category_id = c.category_id " +
                     "WHERE b.brand_name = ? AND p.status = 'active'";

        try {
            Connection con = Database.getConnection();

            if (con == null) {
                return products;
            }

            PreparedStatement ps = con.prepareStatement(sql);
            ps.setString(1, brandName);

            ResultSet rs = ps.executeQuery();

            while (rs.next()) {

                Product product = new Product(
                    rs.getInt("product_id"),
                    rs.getString("product_name"),
                    rs.getString("brand_name"),
                    rs.getString("category_name"),
                    rs.getString("description"),
                    rs.getDouble("price"),
                    rs.getString("image"),
                    rs.getInt("stock")
                );

                products.add(product);
            }

            rs.close();
            ps.close();
            con.close();

        } catch (Exception e) {
            e.printStackTrace();
        }

        return products;
    }

    
      // Add New Product
public boolean addProduct(
    int categoryId,
    int brandId,
    String productName,
    String description,
    double price,
    String image,
    int stock
) {

    String sql = "INSERT INTO products " +
        "(category_id, brand_id, product_name, description, price, image, stock, status) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, 'active')";

    Connection con = null;

    try {
        con = Database.getConnection();

        if (con == null) {
            return false;
        }

        try (PreparedStatement ps = con.prepareStatement(sql)) {

            ps.setInt(1, categoryId);
            ps.setInt(2, brandId);
            ps.setString(3, productName);
            ps.setString(4, description);
            ps.setDouble(5, price);
            ps.setString(6, image);
            ps.setInt(7, stock);

            return ps.executeUpdate() > 0;
        }

    } catch (Exception e) {
        e.printStackTrace();
        return false;

    } finally {
        if (con != null) {
            try {
                con.close();
            } catch (Exception e) {
                e.printStackTrace();
            }
        }
    }
}

    // Update Product
public boolean updateProduct(int productId, int categoryId, int brandId,
        String productName, String description, double price,
        String image, int stock) {

    String sql = "UPDATE products SET category_id=?, brand_id=?, " +
            "product_name=?, description=?, price=?, image=?, stock=? " +
            "WHERE product_id=?";

    try (Connection con = Database.getConnection();
         PreparedStatement ps = con.prepareStatement(sql)) {

        ps.setInt(1, categoryId);
        ps.setInt(2, brandId);
        ps.setString(3, productName);
        ps.setString(4, description);
        ps.setDouble(5, price);
        ps.setString(6, image);
        ps.setInt(7, stock);
        ps.setInt(8, productId);

        return ps.executeUpdate() > 0;

    } catch (SQLException e) {
        e.printStackTrace();
        return false;
    }
}

// Delete Product
public boolean deleteProduct(int productId) {

    String sql = "DELETE FROM products WHERE product_id=?";

    try (Connection con = Database.getConnection();
         PreparedStatement ps = con.prepareStatement(sql)) {

        ps.setInt(1, productId);

        return ps.executeUpdate() > 0;

    } catch (SQLException e) {
        e.printStackTrace();
        return false;
    }
}

}