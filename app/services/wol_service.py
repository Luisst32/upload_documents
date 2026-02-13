import socket
import struct

def send_magic_packet(mac_address: str, broadcast_ip: str = "255.255.255.255", port: int = 9):
    """
    Sends a Wake-On-LAN magic packet to the specified MAC address.
    """
    # Remove separators from MAC
    mac_clean = mac_address.replace(":", "").replace("-", "")
    
    if len(mac_clean) != 12:
        raise ValueError("Invalid MAC address format")

    data = bytes.fromhex("F" * 12 + mac_clean * 16)
    
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
        sock.sendto(data, (broadcast_ip, port))
