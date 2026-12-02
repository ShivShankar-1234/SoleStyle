import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.util.ArrayList;

public class CategoryDAO {

    public ArrayList<String> getAllCategories() {

        ArrayList<String> categories = new ArrayList<>();

        String sql = "SELECT category_name FROM categories ORDER BY category_name";

        try (Connection con = Database.getConnection();
             PreparedStatement ps = con.prepareStatement(sql);
             ResultSet rs = ps.executeQuery()) {

            while (rs.next()) {
                categories.add(rs.getString("category_name"));
            }

        } catch (Exception e) {
            e.printStackTrace();
        }

        return categories;
    }

    // Get all categories with ID and Name
public ArrayList<String[]> getAllCategoriesWithId() {

    ArrayList<String[]> categories = new ArrayList<>();

    String sql = "SELECT category_id, category_name FROM categories ORDER BY category_name";

    try (Connection con = Database.getConnection();
         PreparedStatement ps = con.prepareStatement(sql);
         ResultSet rs = ps.executeQuery()) {

        while (rs.next()) {
            categories.add(new String[] {
                String.valueOf(rs.getInt("category_id")),
                rs.getString("category_name")
            });
        }

    } catch (Exception e) {
        e.printStackTrace();
    }

    return categories;
}
// Add New Category
public boolean addCategory(String categoryName) {

    String sql = "INSERT INTO categories (category_name) VALUES (?)";

    try (Connection con = Database.getConnection();
         PreparedStatement ps = con.prepareStatement(sql)) {

        ps.setString(1, categoryName);
        return ps.executeUpdate() > 0;

    } catch (Exception e) {
        e.printStackTrace();
        return false;
    }
}


// Delete Category
public boolean deleteCategory(int categoryId) {

    String sql = "DELETE FROM categories WHERE category_id = ?";

    try (Connection con = Database.getConnection();
         PreparedStatement ps = con.prepareStatement(sql)) {

        ps.setInt(1, categoryId);
        return ps.executeUpdate() > 0;

    } catch (Exception e) {
        e.printStackTrace();
        return false;
    }
}
}