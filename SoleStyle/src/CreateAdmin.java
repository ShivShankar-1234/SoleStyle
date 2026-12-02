import java.util.Scanner;

public class CreateAdmin {

    public static void main(String[] args) {

        Scanner sc = new Scanner(System.in);
        AdminDAO dao = new AdminDAO();

        System.out.print("Enter Admin Username: ");
        String username = sc.nextLine().trim();

        System.out.print("Enter Admin Password: ");
        String password = sc.nextLine();

        if (username.isEmpty() || password.isEmpty()) {
            System.out.println("Username and password cannot be empty.");
        } else {
            boolean result = dao.addAdmin(username, password);

            if (result) {
                System.out.println("Admin Account Created Successfully!");
            } else {
                System.out.println("Admin Account Creation Failed!");
            }
        }

        sc.close();
    }
}