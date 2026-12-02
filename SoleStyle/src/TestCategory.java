public class TestCategory {
    public static void main(String[] args) {
        CategoryDAO dao = new CategoryDAO();

        for (String[] category : dao.getAllCategoriesWithId()) {
            System.out.println(
                "ID: " + category[0] +
                " | Category: " + category[1]
            );
        }
    }
}