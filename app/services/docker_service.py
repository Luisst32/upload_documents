import docker
from typing import List, Dict, Any, Optional

class DockerService:
    def __init__(self):
        try:
            self.client = docker.from_env()
            self.connected = True
        except docker.errors.DockerException:
            self.connected = False
            self.client = None

    def list_containers(self) -> List[Dict[str, Any]]:
        if not self.connected:
            return []
        
        containers = []
        try:
            # List all containers (running and stopped)
            for c in self.client.containers.list(all=True):
                # Clean name (remove leading /)
                name = c.name.lstrip('/')
                containers.append({
                    "id": c.id[:12],
                    "name": name,
                    "status": c.status,
                    "image": c.image.tags[0] if c.image.tags else "unknown",
                    "ports": str(c.ports)
                })
        except Exception as e:
            print(f"Error listing containers: {e}")
        return containers

    def start_container(self, container_id: str) -> bool:
        if not self.connected: 
            return False
        try:
            c = self.client.containers.get(container_id)
            c.start()
            return True
        except Exception:
            return False

    def stop_container(self, container_id: str) -> bool:
        if not self.connected:
            return False
        try:
            c = self.client.containers.get(container_id)
            c.stop()
            return True
        except Exception:
            return False
    def execute_command(self, container_id: str, command: str, is_minecraft: bool = False, rcon_password: str = None) -> Dict[str, Any]:
        if not self.connected:
            return {"error": "Docker not connected"}
        try:
            c = self.client.containers.get(container_id)
            
            final_cmd = command
            if is_minecraft:
                # Wrap in rcon-cli. 
                safe_cmd = command.replace('"', '\\"')
                
                if rcon_password:
                    # Provide password to rcon-cli
                    # Ensure password is also safe? quotes in password might break it. 
                    # Assuming password doesn't have double quotes for now or escape them too.
                    safe_pw = rcon_password.replace('"', '\\"')
                    final_cmd = f'rcon-cli --password "{safe_pw}" "{safe_cmd}"'
                else:
                    final_cmd = f'rcon-cli "{safe_cmd}"'
            
            # exec_run returns (exit_code, output)
            
            # exec_run returns (exit_code, output)
            exit_code, output = c.exec_run(final_cmd)
            return {
                "exit_code": exit_code,
                "output": output.decode('utf-8') if output else ""
            }
        except Exception as e:
            return {"error": str(e)}

    def get_logs(self, container_id: str, tail: int = 100) -> Dict[str, Any]:
        if not self.connected:
            return {"error": "Docker not connected"}
        try:
            c = self.client.containers.get(container_id)
            # logs() returns bytes
            logs = c.logs(tail=tail)
            return {"logs": logs.decode('utf-8', errors='replace') if logs else ""}
        except Exception as e:
            return {"error": str(e)}

    def get_stats(self, container_id: str) -> Dict[str, Any]:
        if not self.connected:
            return {"error": "Docker not connected"}
        try:
            c = self.client.containers.get(container_id)
            stats = c.stats(stream=False)
            
            # Calculate CPU
            cpu_delta = stats['cpu_stats']['cpu_usage']['total_usage'] - stats['precpu_stats']['cpu_usage']['total_usage']
            system_cpu_delta = stats['cpu_stats']['system_cpu_usage'] - stats['precpu_stats']['system_cpu_usage']
            number_cpus = stats['cpu_stats']['online_cpus']
            
            cpu_percent = 0.0
            if system_cpu_delta > 0 and cpu_delta > 0:
                cpu_percent = (cpu_delta / system_cpu_delta) * number_cpus * 100.0

            # Calculate Memory
            mem_usage = stats['memory_stats']['usage']
            mem_limit = stats['memory_stats']['limit']
            # Optional: subtract cache from usage if available (some docker versions include it in usage)
            # mem_usage = mem_usage - stats['memory_stats'].get('stats', {}).get('cache', 0)
            
            mem_percent = (mem_usage / mem_limit) * 100.0 if mem_limit > 0 else 0.0

            return {
                "cpu_percent": round(cpu_percent, 2),
                "memory_usage": mem_usage, # bytes
                "memory_limit": mem_limit, # bytes
                "memory_percent": round(mem_percent, 2)
            }
        except Exception as e:
            return {"error": str(e)}
