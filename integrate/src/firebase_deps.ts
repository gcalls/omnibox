// Chỉ để `deno cache` (Dockerfile) tải sẵn firebase-admin – src/firebase.ts import động để khởi động nhanh.
import "firebase-admin/app";
import "firebase-admin/auth";
import "firebase-admin/firestore";
