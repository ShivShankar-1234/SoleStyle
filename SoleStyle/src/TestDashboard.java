public class TestDashboard {

    public static void main(String[] args) {

        DashboardDAO dao = new DashboardDAO();

        System.out.println("===== SoleStyle Dashboard =====");

        System.out.println("Total Products: "
                + dao.getTotalProducts());

        System.out.println("Total Brands: "
                + dao.getTotalBrands());

        System.out.println("Total Categories: "
                + dao.getTotalCategories());
    }
}