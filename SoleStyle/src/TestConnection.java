public class TestConnection {
    public static void main(String[] args) {

        Database db = new Database();

        java.sql.Connection con = Database.getConnection();

        if (con != null) {
            System.out.println("SoleStyle Database Connected!");

            try {
                con.close();
            } catch (Exception e) {
                e.printStackTrace();
            }
        }
    }
}