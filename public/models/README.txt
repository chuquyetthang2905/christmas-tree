Model 3D tuỳ chọn: Kenney "Holiday Kit" (CC0) — https://kenney.nl/assets/holiday-kit

1. Tải zip từ trang trên, giải nén, lấy các file .glb trong thư mục "Models/GLB format".
2. Chép những file muốn dùng vào thư mục này (public/models/).
3. Tạo public/models/manifest.json, ví dụ (tên file phải khớp file bạn đã chép):

{
  "gifts": ["present-a-cube.glb", "present-b-round.glb"],
  "cabin": "cabin.glb",
  "locomotive": "train-locomotive.glb",
  "wagon": "train-wagon.glb"
}

Mục nào thiếu file thì app tự dựng bằng hình học (hộp quà, nhà gỗ, tàu hoả).
Tên file chỉ được dùng chữ, số, dấu chấm, gạch ngang, gạch dưới và đuôi .glb.
Model không được nén Draco/Meshopt (để không phải tải decoder từ CDN).
