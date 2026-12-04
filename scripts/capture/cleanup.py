"""Delete the throwaway capture account (sign in, then DELETE /api/account). The password is read back from the
HTTP capture, which is exactly what the capture proves an eavesdropper could do."""
import subprocess

from capture import HERE, TSHARK, curl

pw = subprocess.run([TSHARK, "-r", str(HERE / "http_signin.pcapng"), "-Y", "http.request", "-T", "fields",
                     "-e", "json.value.string"], capture_output=True, text=True).stdout.strip().split(",")[-1]
email = "capture.test.user@example.com"
jar = HERE / "cookies.txt"
print("sign in:", curl("POST", "http://127.0.0.1:3100/api/auth/login", {"email": email, "password": pw}, jar))
print("delete account:", curl("DELETE", "http://127.0.0.1:3100/api/account", {"current_password": pw}, jar))
print("sign in again (expect 401):", curl("POST", "http://127.0.0.1:3100/api/auth/login", {"email": email, "password": pw}))
jar.unlink(missing_ok=True)
