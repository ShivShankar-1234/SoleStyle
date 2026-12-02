public class TestBrand {

    public static void main(String[] args) {

        BrandDAO dao = new BrandDAO();

        int brandId = 7;

        boolean result = dao.deleteBrand(brandId);

        if (result) {
            System.out.println("Brand Deleted Successfully!");
        } else {
            System.out.println("Brand could not be deleted!");
        }
    }
}