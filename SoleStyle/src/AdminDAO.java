import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;

public class AdminDAO {

// Create Admin Account  
public boolean addAdmin(String username, String password) {  

    String sql = "INSERT INTO admins (username, password_hash) VALUES (?, ?)";  

    try {  
        String hashedPassword = PasswordUtil.hashPassword(password);  

        try (Connection con = Database.getConnection();  
             PreparedStatement ps = con.prepareStatement(sql)) {  

            ps.setString(1, username);  
            ps.setString(2, hashedPassword);  

            return ps.executeUpdate() > 0;  
        }  

    } catch (Exception e) {  
        System.out.println("Admin account creation failed.");  
        e.printStackTrace();  
        return false;  
    }  
}  

// Verify Admin Login  
public boolean loginAdmin(String username, String password) {  

    String sql = "SELECT password_hash FROM admins WHERE username = ?";  

    try (Connection con = Database.getConnection();  
         PreparedStatement ps = con.prepareStatement(sql)) {  

        ps.setString(1, username);  

        try (ResultSet rs = ps.executeQuery()) {  

            if (rs.next()) {  
                String storedHash = rs.getString("password_hash");  

                return PasswordUtil.verifyPassword(  
                    password, storedHash  
                );  
            }  
        }  

    } catch (Exception e) {  
        e.printStackTrace();  
    }  

    return false;  
}  

// Change Admin Password  
public boolean changePassword(  
        String username,  
        String currentPassword,  
        String newPassword) {  

    if (newPassword == null || newPassword.length() < 8) {  
        System.out.println("Password must be at least 8 characters.");  
        return false;  
    }  

    String selectSQL =  
        "SELECT password_hash FROM admins WHERE username = ?";  

    String updateSQL =  
        "UPDATE admins SET password_hash = ? WHERE username = ?";  

    try (Connection con = Database.getConnection()) {  

        String storedHash;  

        try (PreparedStatement ps =  
                con.prepareStatement(selectSQL)) {  

            ps.setString(1, username);  

            try (ResultSet rs = ps.executeQuery()) {  

                if (!rs.next()) {  
                    System.out.println("Admin not found.");  
                    return false;  
                }  

                storedHash = rs.getString("password_hash");  
            }  
        }  

        // Verify current password  
        if (!PasswordUtil.verifyPassword(  
                currentPassword, storedHash)) {  

            System.out.println("Current password is incorrect.");  
            return false;  
        }  

        // Hash new password  
        String newHash =  
            PasswordUtil.hashPassword(newPassword);  

        try (PreparedStatement ps =  
                con.prepareStatement(updateSQL)) {  

            ps.setString(1, newHash);  
            ps.setString(2, username);  

            return ps.executeUpdate() > 0;  
        }  

    } catch (Exception e) {  
        System.out.println("Password change failed.");  
        e.printStackTrace();  
        return false;  
    }  
}  

// Change Admin Username

public boolean changeUsername(
String currentUsername,
String currentPassword,
String newUsername) {

if (newUsername == null || newUsername.trim().length() < 3) {  
    System.out.println("Username must be at least 3 characters.");  
    return false;  
}  

newUsername = newUsername.trim();  

String selectSQL =  
    "SELECT password_hash FROM admins WHERE username = ?";  

String updateSQL =  
    "UPDATE admins SET username = ? WHERE username = ?";  

try (Connection con = Database.getConnection()) {  

    String storedHash;  

    try (PreparedStatement ps = con.prepareStatement(selectSQL)) {  

        ps.setString(1, currentUsername);  

        try (ResultSet rs = ps.executeQuery()) {  

            if (!rs.next()) {  
                return false;  
            }  

            storedHash = rs.getString("password_hash");  
        }  
    }  

    if (!PasswordUtil.verifyPassword(  
            currentPassword, storedHash)) {  
        return false;  
    }  

    try (PreparedStatement ps = con.prepareStatement(updateSQL)) {  

        ps.setString(1, newUsername);  
        ps.setString(2, currentUsername);  

        return ps.executeUpdate() > 0;  
    }  

} catch (Exception e) {  
    System.out.println("Username change failed.");  
    e.printStackTrace();  
    return false;  
}

}

}
