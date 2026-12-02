public class Product {

    private int productId;
    private String productName;
    private String brandName;
    private String categoryName;
    private String description;
    private double price;
    private String image;
    private int stock;

    // Constructor
    public Product(int productId, String productName,
                   String brandName, String categoryName,
                   String description, double price,
                   String image, int stock) {

        this.productId = productId;
        this.productName = productName;
        this.brandName = brandName;
        this.categoryName = categoryName;
        this.description = description;
        this.price = price;
        this.image = image;
        this.stock = stock;
    }

    // Getters
    public int getProductId() {
        return productId;
    }

    public String getProductName() {
        return productName;
    }

    public String getBrandName() {
        return brandName;
    }

    public String getCategoryName() {
        return categoryName;
    }

    public String getDescription() {
        return description;
    }

    public double getPrice() {
        return price;
    }

    public String getImage() {
        return image;
    }

    public int getStock() {
        return stock;
    }
}