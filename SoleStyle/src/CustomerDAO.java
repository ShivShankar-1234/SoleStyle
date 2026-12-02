import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;

public class CustomerDAO {

    // Customer Registration
    public boolean registerCustomer(
            String name, String phone,
            String email, String password) {

        String sql =
            "INSERT INTO customers " +
            "(customer_name, phone, email, password_hash) " +
            "VALUES (?, ?, ?, ?)";

        try {
            String hashedPassword =
                PasswordUtil.hashPassword(password);

            try (Connection con = Database.getConnection();
                 PreparedStatement ps = con.prepareStatement(sql)) {

                ps.setString(1, name);
                ps.setString(2, phone);
                ps.setString(3, email);
                ps.setString(4, hashedPassword);

                return ps.executeUpdate() > 0;
            }

        } catch (Exception e) {
            e.printStackTrace();
            return false;
        }
    }

    // Customer Login
    public Customer loginCustomer(String email, String password) {

        String sql =
            "SELECT * FROM customers WHERE email = ?";

        try (Connection con = Database.getConnection();
             PreparedStatement ps = con.prepareStatement(sql)) {

            ps.setString(1, email);

            try (ResultSet rs = ps.executeQuery()) {

                if (rs.next()) {

                    String storedPassword =
                        rs.getString("password_hash");

                    if (PasswordUtil.verifyPassword(
                            password, storedPassword)) {

                        return new Customer(
                            rs.getInt("customer_id"),
                            rs.getString("customer_name"),
                            rs.getString("phone"),
                            rs.getString("email"),
                            ""
                        );
                    }
                }
            }

        } catch (Exception e) {
            e.printStackTrace();
        }

        return null;
    }
}