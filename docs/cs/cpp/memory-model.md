---
title: C++内存模型与并发 (Memory Model & Concurrency)
---

# C++内存模型与并发

C++11引入了标准化的内存模型和并发库，为多线程编程提供了坚实基础。

---

## 1. 线程基础

### 1.1 创建线程

```cpp
#include <thread>

void func(int n) {
    std::cout << "Thread " << n << std::endl;
}

int main() {
    // 函数指针
    std::thread t1(func, 1);

    // Lambda
    std::thread t2([](int n) {
        std::cout << "Thread " << n << std::endl;
    }, 2);

    // 成员函数
    class Worker {
    public:
        void run(int id) { /* ... */ }
    };
    Worker w;
    std::thread t3(&Worker::run, &w, 3);

    t1.join();
    t2.join();
    t3.join();

    return 0;
}
```

### 1.2 线程管理

```cpp
std::thread t(func);

// 等待线程完成
t.join();

// 分离线程（独立运行）
t.detach();

// 检查线程是否可join
if (t.joinable()) {
    t.join();
}

// 获取线程ID
std::thread::id id = t.get_id();

// 硬件并发数
unsigned int n = std::thread::hardware_concurrency();
```

---

## 2. 互斥与同步

### 2.1 mutex

```cpp
#include <mutex>

std::mutex mtx;
int shared_data = 0;

void increment() {
    std::lock_guard<std::mutex> lock(mtx);
    ++shared_data;
}  // 自动解锁

// 手动锁定
void manual() {
    mtx.lock();
    // 临界区
    mtx.unlock();
}
```

### 2.2 锁类型

```cpp
// std::lock_guard - 简单RAII锁
{
    std::lock_guard<std::mutex> lock(mtx);
    // 临界区
}  // 自动解锁

// std::unique_lock - 更灵活的锁
{
    std::unique_lock<std::mutex> lock(mtx);
    // 可以手动解锁
    lock.unlock();
    // 做一些不需要锁的工作
    lock.lock();
    // 继续临界区
}  // 自动解锁

// 多锁锁定 - 避免死锁
std::mutex m1, m2;
{
    std::lock(m1, m2);  // 同时锁定，避免死锁
    std::lock_guard<std::mutex> lock1(m1, std::adopt_lock);
    std::lock_guard<std::mutex> lock2(m2, std::adopt_lock);
}

// std::scoped_lock (C++17) - 同时锁定多个mutex
{
    std::scoped_lock lock(m1, m2);
}

// 递归锁
std::recursive_mutex rec_mtx;
void recursive_func(int n) {
    std::lock_guard<std::recursive_mutex> lock(rec_mtx);
    if (n > 0) recursive_func(n - 1);
}

// 共享锁 (C++14)
std::shared_mutex shared_mtx;
{
    std::shared_lock<std::shared_mutex> read_lock(shared_mtx);  // 多个读者
    // 读操作
}
{
    std::unique_lock<std::shared_mutex> write_lock(shared_mtx);  // 独占写者
    // 写操作
}
```

### 2.3 条件变量

```cpp
#include <condition_variable>

std::mutex mtx;
std::condition_variable cv;
std::queue<int> queue;
bool finished = false;

void producer() {
    for (int i = 0; i < 10; ++i) {
        {
            std::lock_guard<std::mutex> lock(mtx);
            queue.push(i);
        }
        cv.notify_one();  // 或 notify_all()
    }

    {
        std::lock_guard<std::mutex> lock(mtx);
        finished = true;
    }
    cv.notify_all();
}

void consumer() {
    while (true) {
        std::unique_lock<std::mutex> lock(mtx);
        cv.wait(lock, [] { return !queue.empty() || finished; });

        while (!queue.empty()) {
            int val = queue.front();
            queue.pop();
            lock.unlock();
            // 处理val
            std::cout << val << std::endl;
            lock.lock();
        }

        if (finished) break;
    }
}
```

---

## 3. 原子操作

### 3.1 atomic

```cpp
#include <atomic>

std::atomic<int> counter{0};

// 基本操作
counter.store(10);           // 写入
int val = counter.load();    // 读取

// 原子操作
counter.fetch_add(1);        // 原子加，返回旧值
++counter;                   // 原子自增
--counter;                   // 原子自减

// 比较交换（CAS）
int expected = 10;
bool success = counter.compare_exchange_strong(expected, 20);
// 如果counter==10，则设为20，返回true
// 否则expected=counter当前值，返回false
```

### 3.2 内存序

```cpp
std::atomic<int> x{0}, y{0};
int r1, r2;

void thread1() {
    x.store(1, std::memory_order_relaxed);
    y.store(1, std::memory_order_release);  // 释放
}

void thread2() {
    r1 = y.load(std::memory_order_acquire);  // 获取
    r2 = x.load(std::memory_order_relaxed);
}

// 如果r1==1，则r2一定==1（同步保证）
```

| 内存序 | 说明 |
|--------|------|
| memory_order_relaxed | 宽松序，仅原子性 |
| memory_order_consume | 消费序（少用） |
| memory_order_acquire | 获取序，与release配对 |
| memory_order_release | 释放序，与acquire配对 |
| memory_order_acq_rel | 获取-释放序 |
| memory_order_seq_cst | 顺序一致（默认，最强） |

---

## 4. future与async

```cpp
#include <future>

// async启动异步任务
std::future<int> result = std::async(std::launch::async, []() {
    std::this_thread::sleep_for(std::chrono::seconds(1));
    return 42;
});

// 获取结果（阻塞等待）
int val = result.get();

// 检查状态
if (result.valid()) {
    // 可以调用get()
}

// shared_future - 可多次获取
std::shared_future<int> shared = result.share();

// promise - 手动设置值
std::promise<int> p;
std::future<int> f = p.get_future();

std::thread([&p]() {
    p.set_value_at_thread_exit(100);
}).detach();

int val = f.get();
```

---

## 5. 并发容器与算法 (C++17)

```cpp
#include <execution>
#include <algorithm>

std::vector<int> v(1000000);

// 并行执行
std::sort(std::execution::par, v.begin(), v.end());

// 并行+向量化
std::transform(std::execution::par_unseq,
               v.begin(), v.end(), v.begin(),
               [](int x) { return x * x; });
```

---

## 6. 最佳实践

### 6.1 避免死锁

```cpp
// 1. 锁顺序一致
void func1() {
    lock(m1, m2);  // 总是先m1后m2
}
void func2() {
    lock(m1, m2);  // 同样顺序
}

// 2. 避免在持有锁时调用外部代码

// 3. 使用scoped_lock/lock同时获取多锁
```

### 6.2 性能考虑

```cpp
// 减少锁粒度
void process() {
    Data local_copy;
    {
        std::lock_guard<std::mutex> lock(mtx);
        local_copy = shared_data;  // 只复制数据
    }
    // 长操作在锁外进行
    process_data(local_copy);
}

// 使用读写锁
// 读多写少时使用shared_mutex

// 无锁编程（必要时）
std::atomic<int> lock_free_counter;
```
