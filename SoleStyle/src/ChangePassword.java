import java.util.Scanner;

public class ChangePassword {

    public static void main(String[] args) {

        Scanner sc = new Scanner(System.in);
        AdminDAO dao = new AdminDAO();

        System.out.print("Enter Admin Username: ");
        String username = sc.nextLine();

        System.out.print("Enter Current Password: ");
        String currentPassword = sc.nextLine();

        System.out.print("Enter New Password: ");
        String newPassword = sc.nextLine();

        System.out.print("Confirm New Password: ");
        String confirmPassword = sc.nextLine();

        if (!newPassword.equals(confirmPassword)) {

            System.out.println("New passwords do not match!");

        } else {

            boolean result = dao.changePassword(
                username,
                currentPassword,
                newPassword
            );

            if (result) {
                System.out.println("Password Changed Successfully!");
            } else {
                System.out.println("Password Change Failed!");
            }
        }

        sc.close();
    }
}