import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;

public class BrandDAO {

    // View all brands
    public ArrayList<String> getAllBrands() {

        ArrayList<String> brands = new ArrayList<>();

        String sql = "SELECT brand_name FROM brands ORDER BY brand_name";

        try (Connection con = Database.getConnection();
             PreparedStatement ps = con.prepareStatement(sql);
             ResultSet rs = ps.executeQuery()) {

            while (rs.next()) {
                brands.add(rs.getString("brand_name"));
            }

        } catch (SQLException e) {
            e.printStackTrace();
        }

        return brands;
    }

    // Get all brands with ID and Name
public ArrayList<String[]> getAllBrandsWithId() {

    ArrayList<String[]> brands = new ArrayList<>();

    String sql = "SELECT brand_id, brand_name FROM brands ORDER BY brand_name";

    try (Connection con = Database.getConnection();
         PreparedStatement ps = con.prepareStatement(sql);
         ResultSet rs = ps.executeQuery()) {

        while (rs.next()) {
            brands.add(new String[] {
                String.valueOf(rs.getInt("brand_id")),
                rs.getString("brand_name")
            });
        }

    } catch (SQLException e) {
        e.printStackTrace();
    }

    return brands;
}

    // Add new brand
    public boolean addBrand(String brandName) {

        String sql = "INSERT INTO brands (brand_name) VALUES (?)";

        try (Connection con = Database.getConnection();
             PreparedStatement ps = con.prepareStatement(sql)) {

            ps.setString(1, brandName);
            return ps.executeUpdate() > 0;

        } catch (SQLException e) {
            System.out.println("Brand could not be added.");
            e.printStackTrace();
            return false;
        }
    }

    // Update brand
    public boolean updateBrand(int brandId, String brandName) {

        String sql = "UPDATE brands SET brand_name = ? WHERE brand_id = ?";

        try (Connection con = Database.getConnection();
             PreparedStatement ps = con.prepareStatement(sql)) {

            ps.setString(1, brandName);
            ps.setInt(2, brandId);

            return ps.executeUpdate() > 0;

        } catch (SQLException e) {
            e.printStackTrace();
            return false;
        }
    }

    // Delete brand
    public boolean deleteBrand(int brandId) {

        String sql = "DELETE FROM brands WHERE brand_id = ?";

        try (Connection con = Database.getConnection();
             PreparedStatement ps = con.prepareStatement(sql)) {

            ps.setInt(1, brandId);
            return ps.executeUpdate() > 0;

        } catch (SQLException e) {
            System.out.println("Brand could not be deleted.");
            e.printStackTrace();
            return false;
        }
    }
}