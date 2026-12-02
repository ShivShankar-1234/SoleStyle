public class TestProduct {

    public static void main(String[] args) {

        ProductDAO dao = new ProductDAO();

        System.out.println("===== ALL PRODUCTS =====");

        for (Product p : dao.getAllProducts()) {

            System.out.println("Product: " + p.getProductName());
            System.out.println("Brand: " + p.getBrandName());
            System.out.println("Category: " + p.getCategoryName());
            System.out.println("Price: Rs. " + p.getPrice());
            System.out.println("-------------------------");
        }

        System.out.println("===== SPARKS BRAND PRODUCTS =====");

        for (Product p : dao.searchByBrand("Sparks")) {

            System.out.println("Product: " + p.getProductName());
            System.out.println("Brand: " + p.getBrandName());
            System.out.println("Price: Rs. " + p.getPrice());
            System.out.println("-------------------------");
        }
    }
}