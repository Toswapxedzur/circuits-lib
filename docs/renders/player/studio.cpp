// Orthographic clay render for six sharp boxes. All camera and lighting distances
// use model pixels. Read dimensions and pivots from the same source as the GLBs.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <vector>

struct V {
    float x,y,z;
    V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
    V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
    V operator*(float k)const{return {x*k,y*k,z*k};}
    float dot(V b)const{return x*b.x+y*b.y+z*b.z;}
    V unit()const{return *this*(1/std::sqrt(dot(*this)));}
    V cross(V b)const{return {y*b.z-z*b.y,z*b.x-x*b.z,x*b.y-y*b.x};}
};
constexpr V vertical={0,1,0};
struct Box {
    V pivot,offset,r;
    float c,s;
    V local(V a)const{return {a.x,c*a.y+s*a.z,-s*a.y+c*a.z};}
    V world(V a)const{return {a.x,c*a.y-s*a.z,s*a.y+c*a.z};}
    V point(V p)const{return local(p-pivot)-offset;}
    float hit(V p,V d)const{
        V q=point(p),v=local(d);
        V inv={1/(v.x+1e-10f),1/(v.y+1e-10f),1/(v.z+1e-10f)};
        V mid={-q.x*inv.x,-q.y*inv.y,-q.z*inv.z};
        V rad={r.x*std::abs(inv.x),r.y*std::abs(inv.y),r.z*std::abs(inv.z)};
        float near=std::max({mid.x-rad.x,mid.y-rad.y,mid.z-rad.z});
        float far=std::min({mid.x+rad.x,mid.y+rad.y,mid.z+rad.z});
        return near>0 && near<far ? near : 1e5f;
    }
    V normal(V p,float& edge)const{
        V a=point(p);
        float x=r.x-std::abs(a.x),y=r.y-std::abs(a.y),z=r.z-std::abs(a.z);
        if(x<y && x<z){edge=std::min(y,z);return {a.x>0?1.f:-1.f,0,0};}
        if(y<z){edge=std::min(x,z);return world({0,a.y>0?1.f:-1.f,0});}
        edge=std::min(x,y);return world({0,0,a.z>0?1.f:-1.f});
    }
};
std::array<Box,6> boxes;
float first(V p,V d,int skip){
    float t=1e5f;
    for(int i=0;i<6;i++)if(i!=skip)t=std::min(t,boxes[i].hit(p,d));
    return t;
}
const V light=V{-0.66,1.1,0.82}.unit();
constexpr int count=48;
V soft[count],hemi[count];
float shade(V p,V n,int id,float edge,int seed){
    V u=(std::abs(n.y)>.8f?V{1,0,0}:vertical).cross(n).unit(),v=n.cross(u);
    p=p+n*.003f;
    float ao=0,lit=0;
    float k=seed*.024543693f,c=std::cos(k),s=std::sin(k);
    V a=u*c+v*s,b=v*c-u*s;
    for(int j=0;j<count;j++){
        auto h=hemi[j];
        V d=a*h.x+b*h.y+n*h.z;
        float t=first(p,d,id);
        ao+=1.f/(1.f+.65f*t*t);
        if(n.dot(soft[j])>0 && first(p,soft[j],id)>9999)lit+=n.dot(soft[j]);
    }
    float l=lit/count,ambient=ao/count;
    float base=154+28*n.y+9*n.z-9*n.x+100*l-73*ambient;
    // Thin occlusion line in the drawing only, no gap or bevel in the mesh.
    return base-48*std::max(0.f,1-edge/.105f);
}
// Optional atlas lookup pass. Each sample records the part, face and two
// integer texel coordinates plus neutral lighting for the skin renderer.
struct Sample { unsigned char light,face,u,v; };
Sample sample(int id,V q,V n){
    const Box& box=boxes[id];
    V a=box.point(q),r=box.r,m=box.local(n);
    int f;float u,v,w,h;
    if(std::abs(m.x)>.5f){
        f=m.x>0?0:1;u=-m.x*a.z;v=-a.y;w=r.z;h=r.y;
    }else if(std::abs(m.y)>.5f){
        f=m.y>0?2:3;u=a.x;v=m.y*a.z;w=r.x;h=r.z;
    }else{
        f=m.z>0?4:5;u=m.z*a.x;v=-a.y;w=r.x;h=r.y;
    }
    auto index=[](float x,float radius){
        return (unsigned char)std::clamp(int(x+radius),0,int(2*radius)-1);
    };
    return {0,(unsigned char)(id*6+f),index(u,w),index(v,h)};
}
int main(int argc,char**){
    bool atlas=argc>1;
    V a=vertical.cross(light).unit(),b=light.cross(a);
    for(int j=0;j<count;j++){
        float f=(j+.5f)/count,r=std::sqrt(f),phi=j*2.399963f;
        float x=r*std::cos(phi),y=r*std::sin(phi);
        hemi[j]={x,y,std::sqrt(1-f)};
        soft[j]=(light+(a*x+b*y)*.47f).unit();
    }
    int w,h;
    float scale,yaw,pitch;
    if(std::scanf("%d%d%f%f%f",&w,&h,&scale,&yaw,&pitch)!=5)return 1;
    float low=0;
    for(auto& box:boxes){
        auto& p=box.pivot;auto& o=box.offset;auto& r=box.r;
        float theta;
        if(std::scanf("%f%f%f%f%f%f%f%f%f%f",&p.x,&p.y,&p.z,&o.x,&o.y,&o.z,&r.x,&r.y,&r.z,&theta)!=10)return 2;
        box.c=std::cos(theta);box.s=std::sin(theta);
        low=std::min(low,p.y+box.world(o).y-std::abs(r.y*box.c)-std::abs(r.z*box.s));
    }
    V eye={std::sin(yaw)*std::cos(pitch),std::sin(pitch),std::cos(yaw)*std::cos(pitch)};
    V right=vertical.cross(eye).unit(),up=eye.cross(right);
    std::vector<unsigned char> image(w*h);
    std::vector<Sample> samples(atlas?w*h:0,Sample{0,255,0,0});
    for(int j=0;j<h;j++)for(int i=0;i<w;i++){
        V p=eye*60+right*((i+.5f-w*.5f)/scale)+up*((h*.857f-j-.5f)/scale)+vertical*low;
        int id=-1;
        float dist=1e5f;
        for(int k=0;k<6;k++){
            float t=boxes[k].hit(p,eye*(-1));
            if(t<dist){id=k;dist=t;}
        }
        float val=241;
        if(id>=0){
            V q=p-eye*dist;
            float edge;
            V n=boxes[id].normal(q,edge);
            if(atlas)samples[j*w+i]=sample(id,q,n);
            val=shade(q,n,id,edge,((i*173+j*71+i*j*7)&255));
        }else if(eye.y>0.001f){
            V q=p-eye*((p.y-low)/eye.y);
            float f=0;
            for(int sign:{-1,1}){
                float x=std::max(0.f,std::abs(q.x-sign*2.f)-1.8f);
                float z=std::max(0.f,std::abs(q.z)-1.85f);
                f+=.43f*std::exp(-.32f*(x*x+z*z));
            }
            val-=48*std::min(1.f,f)+22*std::exp(-.012f*q.x*q.x-.052f*q.z*q.z);
        }
        image[j*w+i]=(unsigned char)std::clamp(val+.5f,0.f,255.f);
        if(atlas)samples[j*w+i].light=image[j*w+i];
    }
    if(atlas)std::fwrite(samples.data(),sizeof(Sample),samples.size(),stdout);
    else std::fwrite(image.data(),1,image.size(),stdout);
}
