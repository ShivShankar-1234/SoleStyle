import java.util.ArrayList;

public class Order {

    private int orderId;
    private String customerName;
    private String phone;
    private String email;
    private String address;
    private double totalAmount;
    private String orderStatus;
    private String orderDate;

    private ArrayList<OrderItem> items;

    public Order(int orderId, String customerName, String phone,
                 String email, String address, double totalAmount,
                 String orderStatus, String orderDate) {

        this.orderId = orderId;
        this.customerName = customerName;
        this.phone = phone;
        this.email = email;
        this.address = address;
        this.totalAmount = totalAmount;
        this.orderStatus = orderStatus;
        this.orderDate = orderDate;
        this.items = new ArrayList<OrderItem>();
    }

    public int getOrderId() {
        return orderId;
    }

    public String getCustomerName() {
        return customerName;
    }

    public String getPhone() {
        return phone;
    }

    public String getEmail() {
        return email;
    }

    public String getAddress() {
        return address;
    }

    public double getTotalAmount() {
        return totalAmount;
    }

    public String getOrderStatus() {
        return orderStatus;
    }

    public String getOrderDate() {
        return orderDate;
    }

    public ArrayList<OrderItem> getItems() {
        return items;
    }

    public void setItems(ArrayList<OrderItem> items) {
        this.items = items;
    }

    public void setOrderStatus(String orderStatus) {
        this.orderStatus = orderStatus;
    }
}