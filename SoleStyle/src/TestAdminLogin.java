import java.util.Scanner;

public class TestAdminLogin {

    public static void main(String[] args) {

        Scanner sc = new Scanner(System.in);
        AdminDAO dao = new AdminDAO();

        System.out.print("Enter Admin Username: ");
        String username = sc.nextLine();

        System.out.print("Enter Admin Password: ");
        String password = sc.nextLine();

        boolean result = dao.loginAdmin(username, password);

        if (result) {
            System.out.println("Admin Login Successful!");
        } else {
            System.out.println("Invalid Username or Password!");
        }

        sc.close();
    }
}