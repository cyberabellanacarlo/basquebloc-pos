package ph.miso.pos;

import org.json.*;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.*;
import java.util.concurrent.*;

/** Local-only, role-key-authenticated order board. No sales/payment data in snapshots. */
final class StationLink {
    static final int PORT=8789, MAX=262144;
    private volatile ServerSocket server;
    private volatile String kitchen="", display="", snapshot="{}";
    private volatile long published=0;
    private final LinkedHashMap<String,JSONObject> pending=new LinkedHashMap<>();
    private final ExecutorService clients=Executors.newFixedThreadPool(4);
    private static boolean privateIP(InetAddress a) {return a instanceof Inet4Address && (a.isSiteLocalAddress() || a.isLoopbackAddress());}
    static String address() {
        try {
            for(NetworkInterface n:Collections.list(NetworkInterface.getNetworkInterfaces())){
                if(!n.isUp()||n.isLoopback())continue;
                for(InetAddress a:Collections.list(n.getInetAddresses()))if(privateIP(a)&&!a.isLoopbackAddress())return a.getHostAddress();
            }
        } catch(Exception ignored){}
        return "";
    }
    static String key(){byte[] b=new byte[12];new SecureRandom().nextBytes(b);StringBuilder s=new StringBuilder();for(byte x:b)s.append(String.format(Locale.US,"%02x",x&255));return s.toString();}
    synchronized String start(String k,String d) {
        if(!k.matches("[a-f0-9]{24}")||!d.matches("[a-f0-9]{24}")||k.equals(d))return "Invalid pairing codes";
        if(server!=null&&!server.isClosed()&&k.equals(kitchen)&&d.equals(display))return "";
        stop(); kitchen=k;display=d;
        try {
            String ip=address(); if(ip.isEmpty())return "Connect the cashier to Wi-Fi first";
            ServerSocket s=new ServerSocket();s.setReuseAddress(true);s.bind(new InetSocketAddress(ip,PORT));server=s;
            new Thread(()->{while(!s.isClosed()){try{Socket c=s.accept();c.setSoTimeout(3000);clients.execute(()->serve(c));}catch(Exception e){if(s.isClosed())break;}}},"miso-lan-host").start();
            return "";
        }catch(Exception e){stop();return "Cannot start local server. Check Wi-Fi and retry.";}
    }
    synchronized void stop(){if(server!=null)try{server.close();}catch(Exception ignored){}server=null;pending.clear();published=0;snapshot="{}";}
    synchronized void publish(String json){if(json.length()<=MAX){snapshot=json;published=System.currentTimeMillis();}}
    synchronized String commands(){return new JSONArray(pending.values()).toString();}
    synchronized void ack(String id){pending.remove(id);}
    private static String read(InputStream in)throws IOException{
        ByteArrayOutputStream b=new ByteArrayOutputStream();int c;
        while((c=in.read())!=-1&&c!='\n'){if(b.size()>=MAX)throw new IOException("Too large");b.write(c);}
        if(c==-1)throw new EOFException();return b.toString("UTF-8");
    }
    private static void write(OutputStream out,String s)throws IOException{byte[] b=s.getBytes(StandardCharsets.UTF_8);if(b.length>MAX)throw new IOException("Too large");out.write(b);out.write('\n');out.flush();}
    private void serve(Socket s){
        try(Socket c=s){
            if(!privateIP(c.getInetAddress()))return;
            JSONObject q=new JSONObject(read(new BufferedInputStream(c.getInputStream())));
            JSONObject res=new JSONObject();
            synchronized(this){
                String token=q.optString("key"), role=q.optString("role");
                boolean staff="production".equals(role)&&kitchen.equals(token), viewer="customer".equals(role)&&display.equals(token);
                if(!staff&&!viewer){res.put("error","Incorrect pairing code");}
                else if(published==0||System.currentTimeMillis()-published>8000){res.put("error","Cashier is not active");}
                else {
                    JSONObject data=new JSONObject(snapshot);
                    if(viewer){JSONArray safe=new JSONArray(),orders=data.optJSONArray("orders");if(orders!=null)for(int i=0;i<orders.length();i++){JSONObject o=orders.getJSONObject(i);safe.put(new JSONObject().put("orderNo",o.optString("orderNo")).put("status",o.optString("status")));}data.put("orders",safe);}
                    JSONObject cmd=q.optJSONObject("command");
                    if(cmd!=null&&staff){
                        String id=cmd.optString("id"),sale=cmd.optString("saleId"),action=cmd.optString("action");
                        if(id.matches("[A-Za-z0-9-]{1,80}")&&sale.matches("[A-Za-z0-9-]{1,100}")&&Arrays.asList("ready","pickup").contains(action)&&pending.size()<120)
                            pending.putIfAbsent(id,new JSONObject().put("id",id).put("saleId",sale).put("action",action));
                    }
                    res.put("data",data);
                }
            }
            write(c.getOutputStream(),res.toString());
        }catch(Exception ignored){}
    }
    static String exchange(String ip,String request){
        try{
            if(!ip.matches("(?:[0-9]{1,3}\\.){3}[0-9]{1,3}"))throw new IOException("Enter the cashier IPv4 address");
            InetAddress a=InetAddress.getByName(ip);if(!privateIP(a)||a.isLoopbackAddress())throw new IOException("Use a private local Wi-Fi address");
            try(Socket s=new Socket()){s.connect(new InetSocketAddress(a,PORT),2000);s.setSoTimeout(3000);write(s.getOutputStream(),request);return read(new BufferedInputStream(s.getInputStream()));}
        }catch(Exception e){return "{\"error\":\"Cashier unreachable. Check Wi-Fi, address and pairing code.\"}";}
    }
    void destroy(){stop();clients.shutdownNow();}
}
